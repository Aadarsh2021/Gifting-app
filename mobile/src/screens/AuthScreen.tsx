import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { LinearGradient } from '../components/LinearGradient';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  AudioWaveform,
  Zap,
  Smartphone,
  UserCircle2,
  ArrowRight,
  Sparkles,
} from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { useAppStore, UserProfile } from '../store/useAppStore';
import { RootStackParamList } from '../navigation/RootNavigator';
import { authenticateUnified, updateDisplayName } from '../services/api';

export default function AuthScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { setUser, setActiveLanguage } = useAppStore();

  const [phone, setPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [newUserMode, setNewUserMode] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [pendingIdentifier, setPendingIdentifier] = useState('');
  const [pendingUser, setPendingUser] = useState<UserProfile | null>(null);
  const [offlineFallback, setOfflineFallback] = useState(false);

  const finishLogin = (profile: UserProfile) => {
    setActiveLanguage('All');
    setUser(profile);
    navigation.replace('MainTabs');
  };

  const handleAuth = async (method: 'OTP' | 'Google' | 'Apple') => {
    const digits = phone.replace(/\D/g, '');
    const identifier =
      method === 'OTP'
        ? `phone:${digits || '9820477190'}`
        : `${method.toLowerCase()}:demo`;

    setLoading(true);
    try {
      const res = await authenticateUnified({ identifier, method });
      setOfflineFallback(false);
      if (res.isNewUser) {
        setPendingIdentifier(identifier);
        setPendingUser(res.user);
        setDisplayName(res.user.name);
        setNewUserMode(true);
      } else {
        finishLogin(res.user);
      }
    } catch {
      // Offline demo fallback when backend is not running locally
      setOfflineFallback(true);
      const uid = Math.floor(100000 + Math.random() * 899999);
      const fallbackUser: UserProfile = {
        id: `user-${uid}`,
        uid,
        name: digits.length >= 4 ? `User_${digits.slice(-4)}` : `${method}_Host`,
        language: 'Hindi',
        coins: 5000,
        points: 12500,
        wealthLevel: 1,
        charmLevel: 1,
        vipDaysLeft: 3,
        isVanityId: false,
      };
      setPendingIdentifier(identifier);
      setPendingUser(fallbackUser);
      setDisplayName(fallbackUser.name);
      setNewUserMode(true);
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteRegister = async () => {
    if (!pendingUser) return;
    const finalName = displayName.trim() || pendingUser.name;
    if (offlineFallback) {
      finishLogin({ ...pendingUser, name: finalName });
      return;
    }
    setLoading(true);
    try {
      const { user } = await updateDisplayName({
        identifier: pendingIdentifier,
        name: finalName,
      });
      finishLogin(user);
    } catch {
      finishLogin({ ...pendingUser, name: finalName });
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Brand Header */}
      <View style={styles.header}>
        <View style={styles.orbOuter}>
          <LinearGradient
            colors={[COLORS.accentIndigoGlow, COLORS.accentMagenta]}
            style={styles.orbInner}
          >
            <AudioWaveform size={30} color="#FFFFFF" />
          </LinearGradient>
        </View>
        <Text style={styles.brand}>Indigo</Text>
        <Text style={styles.tagline}>Live Voices. Real Rewards.</Text>
      </View>

      {/* Single Glass Card */}
      <View style={styles.card}>
        {newUserMode ? (
          <View style={styles.otpSection}>
            <View style={styles.newBadge}>
              <Sparkles size={13} color={COLORS.emerald} />
              <Text style={styles.newBadgeText}>New Account Detected • Welcome Bonus: 5,000 Coins</Text>
            </View>
            <Text style={styles.setupLabel}>Choose your Display Name</Text>
            <TextInput
              style={styles.nameInput}
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="Your stage name"
              placeholderTextColor={COLORS.textSecondary}
              maxLength={24}
            />
            <TouchableOpacity activeOpacity={0.9} disabled={loading} onPress={handleCompleteRegister}>
              <LinearGradient
                colors={[COLORS.accentIndigo, COLORS.accentMagenta]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.ctaBtn}
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Text style={styles.ctaText}>Create Account &amp; Enter</Text>
                    <ArrowRight size={17} color="#FFFFFF" />
                  </>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <View style={styles.phoneBox}>
              <Text style={styles.prefix}>+91</Text>
              <TextInput
                style={styles.phoneInput}
                value={phone}
                onChangeText={setPhone}
                placeholder="Enter mobile number"
                placeholderTextColor={COLORS.textSecondary}
                keyboardType="phone-pad"
                maxLength={14}
              />
            </View>

            {otpSent ? (
              <View style={styles.otpSection}>
                <TextInput
                  style={styles.otpInput}
                  value={otp}
                  onChangeText={(v) => setOtp(v.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit OTP"
                  placeholderTextColor={COLORS.textSecondary}
                  keyboardType="number-pad"
                  maxLength={6}
                />
                <TouchableOpacity activeOpacity={0.9} disabled={loading} onPress={() => handleAuth('OTP')}>
                  <LinearGradient
                    colors={[COLORS.accentIndigo, COLORS.accentMagenta]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.ctaBtn}
                  >
                    {loading ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <>
                        <Text style={styles.ctaText}>Verify &amp; Continue</Text>
                        <ArrowRight size={17} color="#FFFFFF" />
                      </>
                    )}
                  </LinearGradient>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setOtpSent(false)}>
                  <Text style={styles.changeNumber}>Change number</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity activeOpacity={0.9} onPress={() => setOtpSent(true)}>
                <LinearGradient
                  colors={[COLORS.accentIndigo, COLORS.accentMagenta]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.ctaBtn}
                >
                  <Text style={styles.ctaText}>Continue with OTP</Text>
                  <Zap size={16} color="#FFFFFF" />
                </LinearGradient>
              </TouchableOpacity>
            )}

            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>OR</Text>
              <View style={styles.dividerLine} />
            </View>

            <View style={styles.socialRow}>
              <TouchableOpacity
                style={styles.socialBtn}
                disabled={loading}
                onPress={() => handleAuth('Google')}
              >
                <UserCircle2 size={17} color={COLORS.textPrimary} />
                <Text style={styles.socialText}>Google</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.socialBtn}
                disabled={loading}
                onPress={() => handleAuth('Apple')}
              >
                <Smartphone size={17} color={COLORS.textPrimary} />
                <Text style={styles.socialText}>Apple</Text>
              </TouchableOpacity>
            </View>
          </>
        )}
      </View>

      <Text style={styles.consentText}>
        By continuing, you confirm you are 18+ and accept our Privacy Policy &amp; Terms.
      </Text>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
    gap: 24,
  },
  header: { alignItems: 'center' },
  orbOuter: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: 'rgba(99, 102, 241, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  orbInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  brand: { color: COLORS.textPrimary, fontSize: 28, fontWeight: '800', letterSpacing: -0.4 },
  tagline: { color: COLORS.accentIndigoGlow, fontSize: 13, marginTop: 4, fontWeight: '500' },
  card: {
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: SPACING.lg,
    gap: 14,
  },
  phoneBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  prefix: {
    color: COLORS.gold,
    fontSize: 14,
    fontWeight: '800',
    paddingRight: 10,
    borderRightWidth: 1,
    borderRightColor: 'rgba(255,255,255,0.15)',
  },
  phoneInput: { flex: 1, color: COLORS.textPrimary, fontSize: 15, fontWeight: '600', padding: 0 },
  otpSection: { gap: 10 },
  otpInput: {
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.accentIndigoGlow,
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 4,
    textAlign: 'center',
    paddingVertical: 12,
  },
  newBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.4)',
    borderRadius: RADIUS.full,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  newBadgeText: { color: COLORS.emerald, fontSize: 11, fontWeight: '700' },
  setupLabel: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  nameInput: {
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.accentIndigoGlow,
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '700',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  changeNumber: {
    color: COLORS.textSecondary,
    fontSize: 12,
    textAlign: 'center',
    fontWeight: '600',
  },
  ctaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: RADIUS.full,
  },
  ctaText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dividerLine: { flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.1)' },
  dividerText: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '700' },
  socialRow: { flexDirection: 'row', gap: 10 },
  socialBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    borderRadius: RADIUS.full,
    paddingVertical: 12,
  },
  socialText: { color: COLORS.textPrimary, fontSize: 13, fontWeight: '700' },
  consentText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 16,
  },
});
