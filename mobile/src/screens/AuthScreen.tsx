import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
  ActivityIndicator,
  Animated,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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
  Check,
  ShieldCheck,
} from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { useAppStore, UserProfile } from '../store/useAppStore';
import { INDIAN_LANGUAGES } from '../data/catalog';
import { RootStackParamList } from '../navigation/RootNavigator';
import { authenticateUnified, updateDisplayName } from '../services/api';

export default function AuthScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { setUser, setActiveLanguage } = useAppStore();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const [phone, setPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [resendTimer, setResendTimer] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [newUserMode, setNewUserMode] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [selectedLang, setSelectedLang] = useState<string>('Hindi');
  const [pendingIdentifier, setPendingIdentifier] = useState('');
  const [pendingUser, setPendingUser] = useState<UserProfile | null>(null);
  const [offlineFallback, setOfflineFallback] = useState(false);

  const orbPulse = useRef(new Animated.Value(0.65)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(orbPulse, { toValue: 1, duration: 1300, useNativeDriver: true }),
        Animated.timing(orbPulse, { toValue: 0.65, duration: 1300, useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [orbPulse]);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = setTimeout(() => setResendTimer((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendTimer]);

  const finishLogin = (profile: UserProfile, langOverride?: string) => {
    setActiveLanguage(langOverride ? langOverride : 'All');
    setUser(profile);
    navigation.replace('MainTabs');
  };

  const handleRequestOtp = () => {
    const digits = phone.replace(/\D/g, '');
    if (digits.length > 0 && digits.length < 10) {
      setErrorMsg('Enter a valid 10-digit mobile number (or leave blank for quick demo).');
      return;
    }
    setErrorMsg('');
    setOtpSent(true);
    setResendTimer(30);
  };

  const handleAuth = async (method: 'OTP' | 'Google' | 'Apple') => {
    const digits = phone.replace(/\D/g, '');
    if (method === 'OTP' && otp.length > 0 && otp.length < 4) {
      setErrorMsg('Please enter at least 4 digits for OTP (or leave blank for instant demo).');
      return;
    }
    setErrorMsg('');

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
    const updatedBase: UserProfile = { ...pendingUser, name: finalName, language: selectedLang };

    if (offlineFallback) {
      finishLogin(updatedBase, selectedLang);
      return;
    }
    setLoading(true);
    try {
      const { user } = await updateDisplayName({
        identifier: pendingIdentifier,
        name: finalName,
      });
      finishLogin({ ...user, language: selectedLang }, selectedLang);
    } catch {
      finishLogin(updatedBase, selectedLang);
    } finally {
      setLoading(false);
    }
  };

  const isCompact = width < 360;
  const horizontalPad = width >= 600 ? 32 : isCompact ? 16 : 24;

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top + 20, 32),
            paddingBottom: Math.max(insets.bottom + 20, 28),
            paddingHorizontal: horizontalPad,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.innerShell}>
          {/* Brand Header */}
          <View style={styles.header}>
            <Animated.View style={[styles.orbOuter, { opacity: orbPulse }]}>
              <LinearGradient
                colors={[COLORS.accentIndigoGlow, COLORS.accentMagenta]}
                style={styles.orbInner}
              >
                <AudioWaveform size={30} color="#FFFFFF" />
              </LinearGradient>
            </Animated.View>
            <Text style={[styles.brand, isCompact && { fontSize: 25 }]}>Indigo</Text>
            <Text style={styles.tagline}>Live Voices. Real Rewards.</Text>
            <View style={styles.proofPill}>
              <ShieldCheck size={12} color={COLORS.emerald} />
              <Text style={styles.proofText}>4,200+ Live Rooms • 8 Indian Languages</Text>
            </View>
          </View>

          {/* Single Glass Card */}
          <View style={styles.card}>
            {newUserMode ? (
              <View style={styles.otpSection}>
                <View style={styles.newBadge}>
                  <Sparkles size={13} color={COLORS.emerald} />
                  <Text style={styles.newBadgeText}>Welcome Bonus: 5,000 Free Coins</Text>
                </View>

                <Text style={styles.setupLabel}>Choose your Stage Name</Text>
                <TextInput
                  style={styles.nameInput}
                  value={displayName}
                  onChangeText={setDisplayName}
                  placeholder="Your stage name"
                  placeholderTextColor={COLORS.textSecondary}
                  maxLength={24}
                />

                <Text style={styles.setupLabel}>Preferred Room Language</Text>
                <View style={styles.langGrid}>
                  {INDIAN_LANGUAGES.map((lang) => {
                    const active = selectedLang === lang;
                    return (
                      <TouchableOpacity
                        key={lang}
                        activeOpacity={0.85}
                        onPress={() => setSelectedLang(lang)}
                        style={[styles.langChip, active && styles.langChipActive]}
                      >
                        {active ? <Check size={11} color="#FFFFFF" /> : null}
                        <Text style={[styles.langText, active && styles.langTextActive]}>{lang}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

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
                        <Text style={styles.ctaText}>Enter Indigo</Text>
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
                    onChangeText={(v) => {
                      setPhone(v.replace(/[^\d\s]/g, ''));
                      if (errorMsg) setErrorMsg('');
                    }}
                    placeholder="Enter 10-digit mobile number"
                    placeholderTextColor={COLORS.textSecondary}
                    keyboardType="phone-pad"
                    maxLength={14}
                  />
                </View>

                {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

                {otpSent ? (
                  <View style={styles.otpSection}>
                    <TextInput
                      style={styles.otpInput}
                      value={otp}
                      onChangeText={(v) => {
                        setOtp(v.replace(/\D/g, '').slice(0, 6));
                        if (errorMsg) setErrorMsg('');
                      }}
                      placeholder="• • • • • •"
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
                    <View style={styles.otpFooterRow}>
                      <TouchableOpacity onPress={() => { setOtpSent(false); setErrorMsg(''); }}>
                        <Text style={styles.changeNumber}>Change number</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        disabled={resendTimer > 0}
                        onPress={() => setResendTimer(30)}
                      >
                        <Text style={[styles.resendText, resendTimer > 0 && styles.resendDisabled]}>
                          {resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend OTP'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  <TouchableOpacity activeOpacity={0.9} onPress={handleRequestOtp}>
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
                  <Text style={styles.dividerText}>OR FAST SIGN-IN</Text>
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
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bgPrimary },
  scrollContent: { flexGrow: 1, justifyContent: 'center' },
  innerShell: { width: '100%', maxWidth: 440, alignSelf: 'center', gap: 22 },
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
    marginBottom: 12,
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
  brand: { color: COLORS.textPrimary, fontSize: 30, fontWeight: '800', letterSpacing: -0.4 },
  tagline: { color: COLORS.accentIndigoGlow, fontSize: 13.5, marginTop: 3, fontWeight: '600' },
  proofPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
    borderRadius: RADIUS.full,
    paddingHorizontal: 11,
    paddingVertical: 4,
    marginTop: 10,
  },
  proofText: { color: COLORS.emerald, fontSize: 11, fontWeight: '700' },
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
  errorText: { color: '#F87171', fontSize: 11.5, fontWeight: '600', marginTop: -6 },
  otpSection: { gap: 10 },
  otpInput: {
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.accentIndigoGlow,
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 6,
    textAlign: 'center',
    paddingVertical: 12,
  },
  otpFooterRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 4 },
  changeNumber: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  resendText: { color: COLORS.accentIndigoGlow, fontSize: 12, fontWeight: '700' },
  resendDisabled: { color: COLORS.textSecondary },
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
  langGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  langChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: RADIUS.full,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  langChipActive: { backgroundColor: COLORS.accentIndigo, borderColor: COLORS.accentIndigoGlow },
  langText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  langTextActive: { color: '#FFFFFF', fontWeight: '700' },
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
  dividerText: { color: COLORS.textSecondary, fontSize: 10.5, fontWeight: '700', letterSpacing: 0.5 },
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
