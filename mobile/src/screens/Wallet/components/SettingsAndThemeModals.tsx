import React from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ChevronRight,
  Crown,
  Edit3,
  LogOut,
  Palette,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react-native';
import { LinearGradient } from '../../../components/LinearGradient';
import { useAppStore } from '../../../store/useAppStore';
import { APP_THEMES, COLORS } from '../../../theme/tokens';
import { walletStyles as styles } from '../styles';

interface SettingsModalProps {
  visible: boolean;
  onClose: () => void;
  modalMaxWidth: number;
  height: number;
  horizontalPad: number;
  bottomInset: number;
  vipDaysLeft: number;
  kycStatus?: string;
  onOpenEditProfile: () => void;
  onOpenThemeChooser: () => void;
  onOpenVip: () => void;
  onOpenKyc: () => void;
  onDeleteAccount: () => void;
  onLogout: () => void;
}

export function SettingsModal({
  visible,
  onClose,
  modalMaxWidth,
  height,
  horizontalPad,
  bottomInset,
  vipDaysLeft,
  kycStatus,
  onOpenEditProfile,
  onOpenThemeChooser,
  onOpenVip,
  onOpenKyc,
  onDeleteAccount,
  onLogout,
}: SettingsModalProps) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            {
              maxWidth: modalMaxWidth,
              maxHeight: Math.min(Math.round(height * 0.8), 520),
              paddingHorizontal: horizontalPad,
              paddingBottom: Math.max(bottomInset + 16, 24),
            },
          ]}
        >
          <View style={styles.handle} />
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>Settings</Text>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <X size={16} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            <View style={styles.menuCard}>
              <TouchableOpacity
                style={styles.menuRow}
                onPress={() => {
                  onClose();
                  onOpenEditProfile();
                }}
              >
                <View style={styles.menuLeft}>
                  <Edit3 size={16} color="#CBD5E1" />
                  <Text style={styles.menuTitle}>Edit Profile</Text>
                </View>
                <ChevronRight size={16} color="#64748B" />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.menuRow}
                onPress={() => {
                  onClose();
                  onOpenThemeChooser();
                }}
              >
                <View style={styles.menuLeft}>
                  <Palette size={16} color="#818CF8" />
                  <Text style={styles.menuTitle}>App Theme</Text>
                </View>
                <ChevronRight size={16} color="#64748B" />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.menuRow}
                onPress={() => {
                  onClose();
                  onOpenVip();
                }}
              >
                <View style={styles.menuLeft}>
                  <Crown size={16} color="#F5D08A" />
                  <Text style={styles.menuTitle}>VIP &amp; Vanity ID</Text>
                </View>
                <View style={styles.menuRight}>
                  <Text style={styles.menuSub}>{vipDaysLeft}d left</Text>
                  <ChevronRight size={16} color="#64748B" />
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.menuRow}
                onPress={() => {
                  onClose();
                  onOpenKyc();
                }}
              >
                <View style={styles.menuLeft}>
                  <ShieldCheck size={16} color="#34D399" />
                  <Text style={styles.menuTitle}>Selfie KYC &amp; Safety</Text>
                </View>
                <View style={styles.menuRight}>
                  <Text style={[styles.menuSub, { color: '#34D399' }]}>
                    {kycStatus === 'verified' ? 'Verified' : 'Verify'}
                  </Text>
                  <ChevronRight size={16} color="#64748B" />
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.menuRow, { borderBottomWidth: 0 }]}
                onPress={() => {
                  onClose();
                  onDeleteAccount();
                }}
              >
                <View style={styles.menuLeft}>
                  <Trash2 size={16} color="#F87171" />
                  <Text style={[styles.menuTitle, { color: '#F87171' }]}>Delete account</Text>
                </View>
                <ChevronRight size={16} color="#64748B" />
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={styles.logoutBtn} onPress={onLogout}>
              <LogOut size={15} color="#F87171" />
              <Text style={styles.logoutText}>Log out</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export function ThemeChooserModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isCompact = width < 360;
  const { appTheme, setAppTheme } = useAppStore();

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <TouchableOpacity style={StyleSheet.absoluteFillObject} activeOpacity={1} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              paddingHorizontal: isCompact ? 16 : 20,
              paddingBottom: Math.max(insets.bottom + 16, 24),
            },
          ]}
        >
          <View style={styles.handle} />
          <Text style={[styles.sheetTitle, { marginBottom: 20, marginTop: 10, textAlign: 'center' }]}>
            Choose App Theme
          </Text>
          <Text style={{ color: '#94A3B8', textAlign: 'center', marginBottom: 24, fontSize: 13 }}>
            Change the entire look and feel of the app.
          </Text>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 16 }}>
            {Object.entries(APP_THEMES).map(([key, themeDef]) => {
              const isActive = appTheme === key;
              return (
                <TouchableOpacity
                  key={key}
                  onPress={() => setAppTheme(key as any)}
                  activeOpacity={0.8}
                  style={{
                    width: '45%',
                    backgroundColor: '#11131D',
                    borderRadius: 16,
                    padding: 16,
                    alignItems: 'center',
                    borderWidth: 2,
                    borderColor: isActive ? '#F5D08A' : 'transparent',
                  }}
                >
                  <LinearGradient
                    colors={themeDef.gradient as any}
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: 24,
                      marginBottom: 12,
                      borderWidth: 1,
                      borderColor: 'rgba(255,255,255,0.2)',
                    }}
                  />
                  <Text
                    style={{
                      color: isActive ? '#F5D08A' : '#F8FAFC',
                      fontSize: 13,
                      fontWeight: '700',
                      textAlign: 'center',
                    }}
                  >
                    {themeDef.name}
                  </Text>
                  {isActive && <Text style={{ color: '#F5D08A', fontSize: 12, marginTop: 4 }}>✓ Active</Text>}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}
