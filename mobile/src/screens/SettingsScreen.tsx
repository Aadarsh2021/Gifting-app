import React, { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import Constants from 'expo-constants';
import { CommonActions, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Ban,
  Bell,
  ChevronLeft,
  ChevronRight,
  Globe,
  HelpCircle,
  Info,
  Lock,
  LogOut,
  Palette,
  ShieldCheck,
  Trash2,
  UserCheck,
  Volume2,
  X,
} from 'lucide-react-native';
import AppBackground from '../components/AppBackground';
import AppDialog, { AppDialogConfig } from '../components/AppDialog';
import { INDIAN_LANGUAGES } from '../data/catalog';
import { RootStackParamList } from '../navigation/RootNavigator';
import { deleteAccountApi, verifySelfieKycApi } from '../services/api';
import { updateUserPassword } from '../services/supabase';
import { useAppStore } from '../store/useAppStore';
import { APP_THEMES, COLORS, RADIUS } from '../theme/tokens';
import { ThemeChooserModal } from './Wallet/components/SettingsAndThemeModals';

export default function SettingsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const {
    user,
    appTheme,
    activeLanguage,
    soundEnabled,
    hapticsEnabled,
    notificationsEnabled,
    dmNotificationsEnabled,
    blockedUsers,
    blockedUserIds,
    setActiveLanguage,
    setSoundEnabled,
    setHapticsEnabled,
    setNotificationsEnabled,
    setDmNotificationsEnabled,
    syncProfileToSupabase,
    updateProfile,
    unblockUser,
    endMyLiveRooms,
    logout,
  } = useAppStore();

  const [themeOpen, setThemeOpen] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);
  const [blockedOpen, setBlockedOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState('');

  const [kycBusy, setKycBusy] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [dialog, setDialog] = useState<AppDialogConfig | null>(null);

  const appVersion = Constants.expoConfig?.version || '1.0.0';
  const themeLabel = APP_THEMES[appTheme]?.name || 'Royal Obsidian';
  const horizontalPad = width >= 600 ? 28 : 16;

  const performLogout = async () => {
    try {
      await endMyLiveRooms();
    } catch {
      // Ignore cleanup errors on logout
    }
    logout();
    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: 'Auth' }],
      }),
    );
  };

  const confirmLogout = () => {
    setDialog({
      title: 'Log out of Indigo?',
      message: 'You will be signed out of your account on this device.',
      tone: 'info',
      confirmLabel: 'Log Out',
      cancelLabel: 'Cancel',
      onConfirm: () => {
        setDialog(null);
        void performLogout();
      },
    });
  };

  const confirmDeleteAccount = () => {
    setDialog({
      title: 'Delete Account Permanently?',
      message:
        'This removes your profile, wallet balance, rooms, and messages under DPDP guidelines. This action cannot be undone.',
      tone: 'danger',
      confirmLabel: deleteBusy ? 'Deleting...' : 'Delete Account',
      cancelLabel: 'Cancel',
      onConfirm: async () => {
        if (deleteBusy) return;
        setDialog(null);
        setDeleteBusy(true);
        try {
          await endMyLiveRooms().catch(() => {});
          await deleteAccountApi();
          logout();
          navigation.dispatch(
            CommonActions.reset({
              index: 0,
              routes: [{ name: 'Auth' }],
            }),
          );
        } catch (err) {
          setDialog({
            title: 'Deletion Failed',
            message: err instanceof Error ? err.message : 'Unable to delete account right now.',
            tone: 'danger',
            confirmLabel: 'OK',
          });
        } finally {
          setDeleteBusy(false);
        }
      },
    });
  };

  const handlePasswordChange = async () => {
    if (passwordBusy) return;
    setPasswordError('');
    if (newPassword.length < 6) {
      setPasswordError('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Passwords do not match.');
      return;
    }
    setPasswordBusy(true);
    try {
      await updateUserPassword(newPassword);
      setNewPassword('');
      setConfirmPassword('');
      setPasswordOpen(false);
      setDialog({
        title: 'Password Updated',
        message: 'Your account password has been updated.',
        tone: 'gold',
        confirmLabel: 'OK',
      });
    } catch (err) {
      setPasswordError(
        err instanceof Error
          ? err.message
          : 'Could not update password. Please re-authenticate if your session is old.',
      );
    } finally {
      setPasswordBusy(false);
    }
  };

  const handleVerifyKyc = async () => {
    if (kycBusy) return;
    if (user?.kycStatus === 'verified') {
      setDialog({
        title: 'Selfie KYC Verified',
        message: 'Your identity is already verified for host payouts and safety.',
        tone: 'gold',
        confirmLabel: 'OK',
      });
      return;
    }
    setKycBusy(true);
    try {
      const res = await verifySelfieKycApi();
      updateProfile({ kycStatus: res.kycStatus || 'verified' });
      setDialog({
        title: 'Verification Complete',
        message: 'Your Selfie KYC status is now verified.',
        tone: 'gold',
        confirmLabel: 'OK',
      });
    } catch (err) {
      setDialog({
        title: 'Verification Failed',
        message: err instanceof Error ? err.message : 'Could not complete KYC verification.',
        tone: 'danger',
        confirmLabel: 'OK',
      });
    } finally {
      setKycBusy(false);
    }
  };

  const handleSupport = async () => {
    const mailUrl = `mailto:support@indigo.live?subject=${encodeURIComponent(`Indigo Support (UID ${user?.uid ?? ''})`)}`;
    try {
      const supported = await Linking.canOpenURL(mailUrl);
      if (supported) {
        await Linking.openURL(mailUrl);
        return;
      }
    } catch {
      // Fallback dialog below
    }
    setDialog({
      title: 'Help & Support',
      message: 'Reach our 24/7 safety & support team at support@indigo.live with your Indigo UID.',
      tone: 'gold',
      confirmLabel: 'OK',
    });
  };

  return (
    <View style={styles.screen}>
      <AppBackground />

      <View
        style={[
          styles.header,
          { paddingTop: Math.max(insets.top + 10, 18), paddingHorizontal: horizontalPad },
        ]}
      >
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          accessibilityLabel="Back"
        >
          <ChevronLeft size={20} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Settings</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: horizontalPad,
          paddingBottom: Math.max(insets.bottom + 28, 36),
          gap: 16,
        }}
      >
        {/* Account & Security */}
        <Text style={styles.sectionLabel}>ACCOUNT & SECURITY</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <View style={styles.rowLeft}>
              <UserCheck size={17} color={COLORS.goldSoft} />
              <Text style={styles.rowTitle}>Account ID</Text>
            </View>
            <Text style={styles.rowValue}>ID: {user?.uid ?? '—'}</Text>
          </View>

          <TouchableOpacity
            style={styles.row}
            onPress={() => {
              setPasswordError('');
              setNewPassword('');
              setConfirmPassword('');
              setPasswordOpen(true);
            }}
          >
            <View style={styles.rowLeft}>
              <Lock size={17} color={COLORS.goldSoft} />
              <Text style={styles.rowTitle}>Change Password</Text>
            </View>
            <ChevronRight size={16} color={COLORS.textMuted} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.row} onPress={handleVerifyKyc} disabled={kycBusy}>
            <View style={styles.rowLeft}>
              <ShieldCheck size={17} color={COLORS.emerald} />
              <Text style={styles.rowTitle}>Safety &amp; Selfie KYC</Text>
            </View>
            <View style={styles.rowRight}>
              {kycBusy ? (
                <ActivityIndicator size="small" color={COLORS.goldSoft} />
              ) : (
                <Text
                  style={[
                    styles.rowValue,
                    { color: user?.kycStatus === 'verified' ? COLORS.emerald : COLORS.goldSoft },
                  ]}
                >
                  {user?.kycStatus === 'verified' ? 'Verified' : 'Verify'}
                </Text>
              )}
              <ChevronRight size={16} color={COLORS.textMuted} />
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.row, styles.rowLast]}
            onPress={() => setBlockedOpen(true)}
          >
            <View style={styles.rowLeft}>
              <Ban size={17} color={COLORS.danger} />
              <Text style={styles.rowTitle}>Blocked Users</Text>
            </View>
            <View style={styles.rowRight}>
              <Text style={styles.rowValue}>{blockedUsers.length}</Text>
              <ChevronRight size={16} color={COLORS.textMuted} />
            </View>
          </TouchableOpacity>
        </View>

        {/* Notifications & Audio */}
        <Text style={styles.sectionLabel}>NOTIFICATIONS & AUDIO</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <View style={styles.rowLeft}>
              <Bell size={17} color={COLORS.goldSoft} />
              <Text style={styles.rowTitle}>Room &amp; Gift Alerts</Text>
            </View>
            <Switch
              value={notificationsEnabled}
              onValueChange={setNotificationsEnabled}
              trackColor={{ false: COLORS.bgCardElevated, true: COLORS.surfacePurple }}
              thumbColor={notificationsEnabled ? COLORS.goldSoft : COLORS.textMuted}
            />
          </View>

          <View style={styles.row}>
            <View style={styles.rowLeft}>
              <Bell size={17} color={COLORS.neonPurpleGlow} />
              <Text style={styles.rowTitle}>Direct Message Alerts</Text>
            </View>
            <Switch
              value={dmNotificationsEnabled}
              onValueChange={setDmNotificationsEnabled}
              trackColor={{ false: COLORS.bgCardElevated, true: COLORS.surfacePurple }}
              thumbColor={dmNotificationsEnabled ? COLORS.goldSoft : COLORS.textMuted}
            />
          </View>

          <View style={styles.row}>
            <View style={styles.rowLeft}>
              <Volume2 size={17} color={COLORS.goldSoft} />
              <Text style={styles.rowTitle}>Gift Sound Effects</Text>
            </View>
            <Switch
              value={soundEnabled}
              onValueChange={setSoundEnabled}
              trackColor={{ false: COLORS.bgCardElevated, true: COLORS.surfacePurple }}
              thumbColor={soundEnabled ? COLORS.goldSoft : COLORS.textMuted}
            />
          </View>

          <View style={[styles.row, styles.rowLast]}>
            <View style={styles.rowLeft}>
              <Volume2 size={17} color={COLORS.textSecondary} />
              <Text style={styles.rowTitle}>Haptic Feedback</Text>
            </View>
            <Switch
              value={hapticsEnabled}
              onValueChange={setHapticsEnabled}
              trackColor={{ false: COLORS.bgCardElevated, true: COLORS.surfacePurple }}
              thumbColor={hapticsEnabled ? COLORS.goldSoft : COLORS.textMuted}
            />
          </View>
        </View>

        {/* Appearance & Language */}
        <Text style={styles.sectionLabel}>PREFERENCES</Text>
        <View style={styles.card}>
          <TouchableOpacity style={styles.row} onPress={() => setLanguageOpen(true)}>
            <View style={styles.rowLeft}>
              <Globe size={17} color={COLORS.goldSoft} />
              <Text style={styles.rowTitle}>Language</Text>
            </View>
            <View style={styles.rowRight}>
              <Text style={styles.rowValue}>{activeLanguage}</Text>
              <ChevronRight size={16} color={COLORS.textMuted} />
            </View>
          </TouchableOpacity>

          <TouchableOpacity style={[styles.row, styles.rowLast]} onPress={() => setThemeOpen(true)}>
            <View style={styles.rowLeft}>
              <Palette size={17} color={COLORS.neonPurpleGlow} />
              <Text style={styles.rowTitle}>Theme</Text>
            </View>
            <View style={styles.rowRight}>
              <Text style={styles.rowValue}>{themeLabel}</Text>
              <ChevronRight size={16} color={COLORS.textMuted} />
            </View>
          </TouchableOpacity>
        </View>

        {/* Support & Legal */}
        <Text style={styles.sectionLabel}>SUPPORT & ABOUT</Text>
        <View style={styles.card}>
          <TouchableOpacity style={styles.row} onPress={handleSupport}>
            <View style={styles.rowLeft}>
              <HelpCircle size={17} color={COLORS.goldSoft} />
              <Text style={styles.rowTitle}>Help &amp; Support</Text>
            </View>
            <ChevronRight size={16} color={COLORS.textMuted} />
          </TouchableOpacity>

          <TouchableOpacity style={[styles.row, styles.rowLast]} onPress={() => setAboutOpen(true)}>
            <View style={styles.rowLeft}>
              <Info size={17} color={COLORS.textSecondary} />
              <Text style={styles.rowTitle}>About Indigo</Text>
            </View>
            <View style={styles.rowRight}>
              <Text style={styles.rowValue}>v{appVersion}</Text>
              <ChevronRight size={16} color={COLORS.textMuted} />
            </View>
          </TouchableOpacity>
        </View>

        {/* Danger / Session Actions */}
        <View style={styles.card}>
          <TouchableOpacity
            style={[styles.row, styles.rowLast]}
            onPress={confirmDeleteAccount}
            disabled={deleteBusy}
          >
            <View style={styles.rowLeft}>
              <Trash2 size={17} color={COLORS.danger} />
              <Text style={[styles.rowTitle, { color: COLORS.danger }]}>
                {deleteBusy ? 'Deleting Account...' : 'Delete Account'}
              </Text>
            </View>
            <ChevronRight size={16} color={COLORS.textMuted} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.logoutBtn} onPress={confirmLogout}>
          <LogOut size={16} color={COLORS.danger} />
          <Text style={styles.logoutText}>Log Out</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Theme Modal */}
      <ThemeChooserModal visible={themeOpen} onClose={() => setThemeOpen(false)} />

      {/* Language Modal */}
      <Modal visible={languageOpen} transparent animationType="slide" onRequestClose={() => setLanguageOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalSheet,
              { maxHeight: Math.min(height * 0.72, 480), paddingBottom: Math.max(insets.bottom + 16, 24) },
            ]}
          >
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Preferred Language</Text>
              <TouchableOpacity onPress={() => setLanguageOpen(false)} style={styles.closeBtn}>
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {['All', ...INDIAN_LANGUAGES].map((lang) => {
                const active = activeLanguage === lang;
                return (
                  <TouchableOpacity
                    key={lang}
                    style={[styles.optionRow, active && styles.optionRowActive]}
                    onPress={() => {
                      setActiveLanguage(lang);
                      if (lang !== 'All') {
                        void syncProfileToSupabase({ language: lang });
                      }
                      setLanguageOpen(false);
                    }}
                  >
                    <Text style={[styles.optionText, active && { color: COLORS.goldSoft }]}>{lang}</Text>
                    {active ? <Text style={styles.activeCheck}>Active</Text> : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Blocked Users Modal */}
      <Modal visible={blockedOpen} transparent animationType="slide" onRequestClose={() => setBlockedOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalSheet,
              { maxHeight: Math.min(height * 0.72, 460), paddingBottom: Math.max(insets.bottom + 16, 24) },
            ]}
          >
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Blocked Users</Text>
              <TouchableOpacity onPress={() => setBlockedOpen(false)} style={styles.closeBtn}>
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
            {blockedUsers.length === 0 ? (
              <Text style={styles.emptyText}>You haven&apos;t blocked anyone.</Text>
            ) : (
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {blockedUsers.map((name, idx) => (
                  <View key={`${name}-${idx}`} style={styles.optionRow}>
                    <Text style={styles.optionText}>{name}</Text>
                    <TouchableOpacity
                      style={styles.unblockBtn}
                      onPress={() => void unblockUser(name, blockedUserIds[idx])}
                    >
                      <Text style={styles.unblockText}>Unblock</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Change Password Modal */}
      <Modal visible={passwordOpen} transparent animationType="slide" onRequestClose={() => setPasswordOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Change Password</Text>
              <TouchableOpacity onPress={() => setPasswordOpen(false)} style={styles.closeBtn}>
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.input}
              value={newPassword}
              onChangeText={(v) => {
                setNewPassword(v);
                if (passwordError) setPasswordError('');
              }}
              placeholder="New password (min 6 characters)"
              placeholderTextColor={COLORS.textMuted}
              secureTextEntry
              autoCapitalize="none"
            />
            <TextInput
              style={styles.input}
              value={confirmPassword}
              onChangeText={(v) => {
                setConfirmPassword(v);
                if (passwordError) setPasswordError('');
              }}
              placeholder="Confirm new password"
              placeholderTextColor={COLORS.textMuted}
              secureTextEntry
              autoCapitalize="none"
            />
            {passwordError ? <Text style={styles.errorText}>{passwordError}</Text> : null}
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={handlePasswordChange}
              disabled={passwordBusy}
            >
              {passwordBusy ? (
                <ActivityIndicator color={COLORS.bgPrimary} />
              ) : (
                <Text style={styles.primaryBtnText}>Update Password</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* About Modal */}
      <Modal visible={aboutOpen} transparent animationType="slide" onRequestClose={() => setAboutOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>About Indigo</Text>
              <TouchableOpacity onPress={() => setAboutOpen(false)} style={styles.closeBtn}>
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={styles.aboutText}>
              Indigo v{appVersion}{'\n\n'}
              Indigo is an 18+ social voice, live video, and PK entertainment platform. Under DPDP guidelines, you retain full control of your account data and can request permanent deletion at any time from Settings.
            </Text>
          </View>
        </View>
      </Modal>

      <AppDialog dialog={dialog} onClose={() => setDialog(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bgPrimary },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 14,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { color: COLORS.textPrimary, fontSize: 18, fontWeight: '800', letterSpacing: -0.2 },
  headerSpacer: { width: 38 },
  sectionLabel: {
    color: COLORS.goldSoft,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: -8,
    marginLeft: 4,
  },
  card: {
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  rowLast: { borderBottomWidth: 0 },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowTitle: { color: COLORS.textPrimary, fontSize: 14.5, fontWeight: '600' },
  rowValue: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '600' },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
    borderRadius: RADIUS.full,
    paddingVertical: 14,
    marginTop: 4,
  },
  logoutText: { color: COLORS.danger, fontSize: 14.5, fontWeight: '700' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(5, 5, 10, 0.86)', justifyContent: 'flex-end' },
  modalSheet: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    backgroundColor: COLORS.bgCard,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: COLORS.goldBorder,
    paddingHorizontal: 20,
    paddingTop: 10,
    gap: 12,
  },
  modalHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.borderSubtle,
    alignSelf: 'center',
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { color: COLORS.textPrimary, fontSize: 16, fontWeight: '700' },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.bgCardElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bgCardElevated,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
  },
  optionRowActive: {
    backgroundColor: 'rgba(245, 208, 138, 0.12)',
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
  },
  optionText: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '600' },
  activeCheck: { color: COLORS.goldSoft, fontSize: 12, fontWeight: '700' },
  emptyText: { color: COLORS.textSecondary, fontSize: 13.5, textAlign: 'center', paddingVertical: 18 },
  unblockBtn: {
    backgroundColor: COLORS.surfacePurple,
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
    borderRadius: RADIUS.full,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  unblockText: { color: COLORS.goldSoft, fontSize: 12, fontWeight: '700' },
  input: {
    backgroundColor: COLORS.bgCardElevated,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    color: COLORS.textPrimary,
    fontSize: 14.5,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  errorText: { color: COLORS.danger, fontSize: 12.5, fontWeight: '500' },
  primaryBtn: {
    backgroundColor: COLORS.goldSoft,
    borderRadius: RADIUS.full,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryBtnText: { color: COLORS.bgPrimary, fontSize: 14.5, fontWeight: '800' },
  aboutText: { color: COLORS.textSecondary, fontSize: 13.5, lineHeight: 20, paddingBottom: 8 },
});
