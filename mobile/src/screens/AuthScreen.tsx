import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  ScrollView,
  Modal,
  Image,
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
  ChevronDown,
  X,
  Gift,
  MessageSquare,
  Calendar,
} from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { useAppStore, UserProfile } from '../store/useAppStore';
import { INDIAN_LANGUAGES } from '../data/catalog';
import { RootStackParamList } from '../navigation/RootNavigator';
import { authenticateUnified, updateDisplayName } from '../services/api';

const COUNTRY_CODES = [
  { code: '+91', label: 'India', flag: '🇮🇳' },
  { code: '+971', label: 'UAE', flag: '🇦🇪' },
  { code: '+1', label: 'USA', flag: '🇺🇸' },
  { code: '+44', label: 'UK', flag: '🇬🇧' },
  { code: '+65', label: 'Singapore', flag: '🇸🇬' },
] as const;

const AVATAR_PRESETS = [
  'https://i.pravatar.cc/200?u=indigo-djsir',
  'https://i.pravatar.cc/200?u=indigo-ananya',
  'https://i.pravatar.cc/200?u=indigo-aarav',
  'https://i.pravatar.cc/200?u=indigo-simran',
  'https://i.pravatar.cc/200?u=indigo-kabir',
  'https://i.pravatar.cc/200?u=indigo-riya',
];

const GENDERS = ['Male', 'Female', 'Other'] as const;
const BIRTH_YEARS = [2006, 2004, 2002, 2000, 1998, 1996, 1994, 1990] as const;

export default function AuthScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { setUser, setActiveLanguage, redeemReferralCode } = useAppStore();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const [countryIdx, setCountryIdx] = useState(0);
  const [phone, setPhone] = useState('');
  const [otpChannel, setOtpChannel] = useState<'SMS' | 'WhatsApp'>('SMS');
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [resendTimer, setResendTimer] = useState(0);
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);

  // Registration (only when account doesn't exist)
  const [step, setStep] = useState<'login' | 'profile'>('login');
  const [displayName, setDisplayName] = useState('');
  const [selectedLang, setSelectedLang] = useState<string>('Hindi');
  const [selectedAvatar, setSelectedAvatar] = useState<string>(AVATAR_PRESETS[0]);
  const [selectedGender, setSelectedGender] = useState<(typeof GENDERS)[number]>('Male');
  const [birthYear, setBirthYear] = useState<number>(2000);
  const [inviteCode, setInviteCode] = useState('');
  const [pendingIdentifier, setPendingIdentifier] = useState('');
  const [pendingUser, setPendingUser] = useState<UserProfile | null>(null);
  const [offlineFallback, setOfflineFallback] = useState(false);

  const otpInputRef = useRef<TextInput>(null);
  const orbPulse = useRef(new Animated.Value(0.7)).current;
  const cardSlide = useRef(new Animated.Value(14)).current;
  const cardOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(orbPulse, { toValue: 1, duration: 1300, useNativeDriver: true }),
        Animated.timing(orbPulse, { toValue: 0.7, duration: 1300, useNativeDriver: true }),
      ]),
    );
    pulseLoop.start();
    return () => pulseLoop.stop();
  }, [orbPulse]);

  useEffect(() => {
    cardSlide.setValue(14);
    cardOpacity.setValue(0.25);
    Animated.parallel([
      Animated.spring(cardSlide, { toValue: 0, friction: 7, tension: 85, useNativeDriver: true }),
      Animated.timing(cardOpacity, { toValue: 1, duration: 240, useNativeDriver: true }),
    ]).start();
  }, [otpSent, step, cardSlide, cardOpacity]);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = setTimeout(() => setResendTimer((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendTimer]);

  const finishLogin = (profile: UserProfile, langOverride?: string) => {
    setActiveLanguage(langOverride || 'All');
    setUser(profile);
    navigation.replace('MainTabs');
  };

  const handleRequestOtp = () => {
    if (!acceptedTerms) {
      setErrorMsg('Please accept the 18+ Terms & DPDP Policy to continue.');
      return;
    }
    const digits = phone.replace(/\D/g, '');
    if (digits.length > 0 && digits.length < 10) {
      setErrorMsg('Enter a valid 10-digit mobile number (or tap Demo).');
      return;
    }
    setErrorMsg('');
    setOtpSent(true);
    setResendTimer(30);
    setTimeout(() => otpInputRef.current?.focus(), 120);
  };

  const handleAuth = async (method: 'OTP' | 'Google' | 'Apple') => {
    if (!acceptedTerms) {
      setErrorMsg('Please accept the 18+ Terms & DPDP Policy to continue.');
      return;
    }
    const digits = phone.replace(/\D/g, '');
    if (method === 'OTP' && otp.length > 0 && otp.length < 4) {
      setErrorMsg('Please enter at least 4 digits for OTP (or tap Demo OTP).');
      return;
    }
    setErrorMsg('');

    const dial = COUNTRY_CODES[countryIdx].code;
    const identifier =
      method === 'OTP'
        ? `phone:${dial}${digits || '9820477190'}`
        : `${method.toLowerCase()}:demo`;

    setLoading(true);
    try {
      const res = await authenticateUnified({ identifier, method });
      setOfflineFallback(false);
      if (res.isNewUser) {
        setPendingIdentifier(identifier);
        setPendingUser(res.user);
        setDisplayName(res.user.name);
        setStep('profile');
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
        avatar: AVATAR_PRESETS[0],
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
      setStep('profile');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateProfile = async () => {
    if (!pendingUser) return;
    if (new Date().getFullYear() - birthYear < 18) {
      setErrorMsg('You must be 18+ to join Indigo.');
      return;
    }
    setErrorMsg('');

    const finalName = displayName.trim() || pendingUser.name;
    const completedProfile: UserProfile = {
      ...pendingUser,
      name: finalName,
      language: selectedLang,
      avatar: selectedAvatar,
      gender: selectedGender,
      birthYear,
    };

    const applyInviteIfEntered = () => {
      if (inviteCode.trim().length >= 4) {
        redeemReferralCode(inviteCode.trim());
      }
    };

    if (offlineFallback) {
      finishLogin(completedProfile, selectedLang);
      applyInviteIfEntered();
      return;
    }

    setLoading(true);
    try {
      const { user } = await updateDisplayName({
        identifier: pendingIdentifier,
        name: finalName,
      });
      finishLogin(
        {
          ...user,
          language: selectedLang,
          avatar: selectedAvatar,
          gender: selectedGender,
          birthYear,
        },
        selectedLang,
      );
      applyInviteIfEntered();
    } catch {
      finishLogin(completedProfile, selectedLang);
      applyInviteIfEntered();
    } finally {
      setLoading(false);
    }
  };

  const country = COUNTRY_CODES[countryIdx];
  const isCompact = width < 360;
  const horizontalPad = width >= 600 ? 32 : isCompact ? 16 : 20;
  const maskedPhone = phone.replace(/\D/g, '') || '9820477190';

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <LinearGradient
        colors={['#0B0F19', '#19113B', '#0B0F19']}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top + 16, 28),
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

            <Text style={[styles.brand, isCompact && { fontSize: 26 }]}>Indigo</Text>
            <Text style={styles.tagline}>
              {step === 'profile'
                ? 'Create your profile to start partying'
                : 'Live Voices. PK Battles. Real Rewards.'}
            </Text>
          </View>

          {/* Main Card */}
          <Animated.View
            style={[
              styles.card,
              { opacity: cardOpacity, transform: [{ translateY: cardSlide }] },
            ]}
          >
            {step === 'profile' ? (
              <View style={styles.sectionGap}>
                <View style={styles.newBadge}>
                  <Sparkles size={13} color={COLORS.emerald} />
                  <Text style={styles.newBadgeText}>New Account • +5,000 Welcome Coins</Text>
                </View>

                <Text style={styles.setupLabel}>Choose Avatar</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.avatarPickerRow}
                >
                  {AVATAR_PRESETS.map((uri) => {
                    const active = selectedAvatar === uri;
                    return (
                      <TouchableOpacity
                        key={uri}
                        onPress={() => setSelectedAvatar(uri)}
                        style={[styles.presetAvatarWrap, active && styles.presetAvatarActive]}
                      >
                        <Image source={{ uri }} style={styles.presetAvatarImg} />
                        {active ? (
                          <View style={styles.presetCheck}>
                            <Check size={9} color="#2A1700" />
                          </View>
                        ) : null}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                <Text style={styles.setupLabel}>Stage Name &amp; 18+ Birth Year</Text>
                <View style={styles.nameYearRow}>
                  <TextInput
                    style={[styles.nameInput, { flex: 1 }]}
                    value={displayName}
                    onChangeText={setDisplayName}
                    placeholder="Enter your stage name"
                    placeholderTextColor={COLORS.textSecondary}
                    maxLength={24}
                  />
                  <TouchableOpacity
                    style={styles.yearChip}
                    onPress={() => {
                      const nextIdx =
                        (BIRTH_YEARS.indexOf(birthYear as (typeof BIRTH_YEARS)[number]) + 1) %
                        BIRTH_YEARS.length;
                      setBirthYear(BIRTH_YEARS[nextIdx]);
                    }}
                  >
                    <Calendar size={12} color={COLORS.gold} />
                    <Text style={styles.yearChipText}>{birthYear}</Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.setupLabel}>Gender</Text>
                <View style={styles.genderRow}>
                  {GENDERS.map((g) => {
                    const active = selectedGender === g;
                    return (
                      <TouchableOpacity
                        key={g}
                        onPress={() => setSelectedGender(g)}
                        style={[styles.genderChip, active && styles.genderChipActive]}
                      >
                        <Text style={[styles.genderText, active && styles.genderTextActive]}>
                          {g}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.setupLabel}>Preferred Language</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 7 }}
                >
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
                </ScrollView>

                <View style={styles.inviteBox}>
                  <Gift size={14} color={COLORS.gold} />
                  <TextInput
                    style={styles.inviteInput}
                    value={inviteCode}
                    onChangeText={setInviteCode}
                    placeholder="Invite code (optional • +250c)"
                    placeholderTextColor={COLORS.textSecondary}
                    autoCapitalize="characters"
                    maxLength={16}
                  />
                </View>

                {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

                <TouchableOpacity activeOpacity={0.9} disabled={loading} onPress={handleCreateProfile}>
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
                        <Text style={styles.ctaText}>Create Profile &amp; Enter</Text>
                        <ArrowRight size={17} color="#FFFFFF" />
                      </>
                    )}
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <View style={styles.phoneBox}>
                  <TouchableOpacity
                    style={styles.countryBtn}
                    onPress={() => setCountryPickerOpen(true)}
                  >
                    <Text style={styles.flagText}>{country.flag}</Text>
                    <Text style={styles.prefix}>{country.code}</Text>
                    <ChevronDown size={13} color={COLORS.gold} />
                  </TouchableOpacity>
                  <TextInput
                    style={styles.phoneInput}
                    value={phone}
                    onChangeText={(v) => {
                      setPhone(v.replace(/[^\d\s]/g, ''));
                      if (errorMsg) setErrorMsg('');
                    }}
                    placeholder="10-digit mobile number"
                    placeholderTextColor={COLORS.textSecondary}
                    keyboardType="phone-pad"
                    maxLength={14}
                  />
                  {phone ? (
                    <TouchableOpacity
                      onPress={() => setPhone('')}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <X size={14} color={COLORS.textSecondary} />
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      onPress={() => setPhone('9820477190')}
                      style={styles.demoFillChip}
                    >
                      <Text style={styles.demoFillText}>Demo</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {!otpSent ? (
                  <View style={styles.channelRow}>
                    <TouchableOpacity
                      onPress={() => setOtpChannel('SMS')}
                      style={[styles.channelChip, otpChannel === 'SMS' && styles.channelChipActive]}
                    >
                      <MessageSquare
                        size={12}
                        color={otpChannel === 'SMS' ? '#FFFFFF' : COLORS.textSecondary}
                      />
                      <Text style={[styles.channelText, otpChannel === 'SMS' && { color: '#FFFFFF' }]}>
                        SMS OTP
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setOtpChannel('WhatsApp')}
                      style={[
                        styles.channelChip,
                        otpChannel === 'WhatsApp' && styles.channelChipWa,
                      ]}
                    >
                      <MessageSquare
                        size={12}
                        color={otpChannel === 'WhatsApp' ? COLORS.emerald : COLORS.textSecondary}
                      />
                      <Text
                        style={[
                          styles.channelText,
                          otpChannel === 'WhatsApp' && { color: COLORS.emerald },
                        ]}
                      >
                        WhatsApp OTP
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : null}

                {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

                {otpSent ? (
                  <View style={styles.sectionGap}>
                    <View style={styles.otpHeaderRow}>
                      <Text style={styles.otpSentLabel}>
                        {otpChannel} code sent to {country.code} ••••••{maskedPhone.slice(-4)}
                      </Text>
                      <TouchableOpacity
                        onPress={() => {
                          setOtp('123456');
                          setErrorMsg('');
                        }}
                        style={styles.demoFillChip}
                      >
                        <Text style={styles.demoFillText}>Demo OTP</Text>
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                      activeOpacity={1}
                      onPress={() => otpInputRef.current?.focus()}
                      style={styles.otpBoxesWrap}
                    >
                      {Array.from({ length: 6 }, (_, i) => {
                        const char = otp[i] ?? '';
                        const focused = i === otp.length || (otp.length === 6 && i === 5);
                        return (
                          <View
                            key={i}
                            style={[styles.otpDigitBox, focused && styles.otpDigitBoxActive]}
                          >
                            <Text style={styles.otpDigitText}>{char || '•'}</Text>
                          </View>
                        );
                      })}
                      <TextInput
                        ref={otpInputRef}
                        value={otp}
                        onChangeText={(v) => {
                          setOtp(v.replace(/\D/g, '').slice(0, 6));
                          if (errorMsg) setErrorMsg('');
                        }}
                        keyboardType="number-pad"
                        maxLength={6}
                        style={styles.hiddenOtpInput}
                        caretHidden
                      />
                    </TouchableOpacity>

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
                      <TouchableOpacity
                        onPress={() => {
                          setOtpSent(false);
                          setOtp('');
                          setErrorMsg('');
                        }}
                      >
                        <Text style={styles.changeNumber}>Change number</Text>
                      </TouchableOpacity>
                      <TouchableOpacity disabled={resendTimer > 0} onPress={() => setResendTimer(30)}>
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
                      <Text style={styles.ctaText}>Continue with {otpChannel} OTP</Text>
                      <Zap size={16} color="#FFFFFF" />
                    </LinearGradient>
                  </TouchableOpacity>
                )}

                <View style={styles.dividerRow}>
                  <View style={styles.dividerLine} />
                  <Text style={styles.dividerText}>OR CONTINUE WITH</Text>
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
          </Animated.View>

          {/* 18+ Terms Checkbox */}
          <View style={styles.consentRow}>
            <TouchableOpacity
              onPress={() => {
                setAcceptedTerms((v) => !v);
                if (errorMsg) setErrorMsg('');
              }}
              style={[styles.checkbox, acceptedTerms && styles.checkboxChecked]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: acceptedTerms }}
            >
              {acceptedTerms ? <Check size={11} color={COLORS.bgPrimary} /> : null}
            </TouchableOpacity>
            <Text style={styles.consentText}>
              I am 18+ and accept{' '}
              <Text style={styles.consentLink} onPress={() => setTermsOpen(true)}>
                Terms &amp; DPDP Privacy Policy
              </Text>
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* Country Code Picker Modal */}
      <Modal
        visible={countryPickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCountryPickerOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { paddingBottom: Math.max(insets.bottom + 16, 22) }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Country Code</Text>
              <TouchableOpacity
                onPress={() => setCountryPickerOpen(false)}
                style={styles.closeModalBtn}
              >
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
            {COUNTRY_CODES.map((c, idx) => (
              <TouchableOpacity
                key={c.code}
                style={[styles.countryRow, idx === countryIdx && styles.countryRowActive]}
                onPress={() => {
                  setCountryIdx(idx);
                  setCountryPickerOpen(false);
                }}
              >
                <Text style={styles.countryRowText}>
                  {c.flag}  {c.label}
                </Text>
                <Text style={styles.countryRowCode}>{c.code}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>

      {/* 18+ Terms & DPDP Privacy Modal */}
      <Modal
        visible={termsOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setTermsOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { paddingBottom: Math.max(insets.bottom + 16, 22) }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>18+ Community &amp; DPDP Privacy</Text>
              <TouchableOpacity onPress={() => setTermsOpen(false)} style={styles.closeModalBtn}>
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalBodyText}>
              Indigo is an 18+ social voice &amp; gifting platform. Under India DPDP guidelines, you can delete your account anytime from Me → Delete (DPDP). All room mini-games use coin-only social RNG.
            </Text>
            <TouchableOpacity style={styles.modalCtaBtn} onPress={() => setTermsOpen(false)}>
              <Text style={styles.modalCtaText}>Got It</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bgPrimary },
  scrollContent: { flexGrow: 1, justifyContent: 'center' },
  innerShell: { width: '100%', maxWidth: 440, alignSelf: 'center', gap: 16 },
  header: { alignItems: 'center' },
  orbOuter: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: 'rgba(99, 102, 241, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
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
  tagline: { color: COLORS.accentIndigoGlow, fontSize: 13, marginTop: 3, fontWeight: '600', textAlign: 'center' },
  card: {
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    padding: SPACING.lg,
    gap: 12,
  },
  sectionGap: { gap: 10 },
  phoneBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 9,
  },
  countryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingRight: 9,
    borderRightWidth: 1,
    borderRightColor: 'rgba(255,255,255,0.15)',
  },
  flagText: { fontSize: 15 },
  prefix: { color: COLORS.gold, fontSize: 13.5, fontWeight: '800' },
  phoneInput: { flex: 1, color: COLORS.textPrimary, fontSize: 15, fontWeight: '600', padding: 0 },
  demoFillChip: {
    backgroundColor: 'rgba(99,102,241,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(99,102,241,0.45)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  demoFillText: { color: COLORS.textPrimary, fontSize: 10.5, fontWeight: '800' },
  channelRow: { flexDirection: 'row', gap: 8 },
  channelChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  channelChipActive: { backgroundColor: COLORS.accentIndigo, borderColor: COLORS.accentIndigoGlow },
  channelChipWa: { backgroundColor: 'rgba(16,185,129,0.14)', borderColor: COLORS.emerald },
  channelText: { color: COLORS.textSecondary, fontSize: 11.5, fontWeight: '700' },
  errorText: { color: '#F87171', fontSize: 11.5, fontWeight: '600', marginTop: -2 },
  otpHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  otpSentLabel: { color: COLORS.textSecondary, fontSize: 11.5, fontWeight: '600', flexShrink: 1 },
  otpBoxesWrap: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
    position: 'relative',
  },
  otpDigitBox: {
    flex: 1,
    height: 46,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpDigitBoxActive: {
    borderColor: COLORS.accentIndigoGlow,
    backgroundColor: 'rgba(99,102,241,0.12)',
  },
  otpDigitText: { color: COLORS.textPrimary, fontSize: 18, fontWeight: '800' },
  hiddenOtpInput: { ...StyleSheet.absoluteFillObject, opacity: 0.01 },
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
  setupLabel: { color: COLORS.textSecondary, fontSize: 11.5, fontWeight: '700' },
  avatarPickerRow: { gap: 10, paddingVertical: 2 },
  presetAvatarWrap: {
    width: 46,
    height: 46,
    borderRadius: 23,
    padding: 2,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  presetAvatarActive: { borderColor: COLORS.gold },
  presetAvatarImg: { width: '100%', height: '100%', borderRadius: 21 },
  presetCheck: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameYearRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  nameInput: {
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.accentIndigoGlow,
    color: COLORS.textPrimary,
    fontSize: 14.5,
    fontWeight: '700',
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  yearChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.4)',
    paddingHorizontal: 11,
    paddingVertical: 11,
  },
  yearChipText: { color: COLORS.goldSoft, fontSize: 13, fontWeight: '800' },
  genderRow: { flexDirection: 'row', gap: 8 },
  genderChip: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
  },
  genderChipActive: { backgroundColor: COLORS.accentMagentaDeep, borderColor: COLORS.accentMagenta },
  genderText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  genderTextActive: { color: '#FFFFFF', fontWeight: '800' },
  langChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: RADIUS.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  langChipActive: { backgroundColor: COLORS.accentIndigo, borderColor: COLORS.accentIndigoGlow },
  langText: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '600' },
  langTextActive: { color: '#FFFFFF', fontWeight: '700' },
  inviteBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.32)',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  inviteInput: { flex: 1, color: COLORS.textPrimary, fontSize: 12.5, fontWeight: '600', padding: 0 },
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
  dividerText: { color: COLORS.textSecondary, fontSize: 10, fontWeight: '700', letterSpacing: 0.5 },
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
    paddingVertical: 11,
  },
  socialText: { color: COLORS.textPrimary, fontSize: 13, fontWeight: '700' },
  consentRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  checkbox: {
    width: 17,
    height: 17,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: COLORS.textSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: { backgroundColor: COLORS.emerald, borderColor: COLORS.emerald },
  consentText: { color: COLORS.textSecondary, fontSize: 11.5 },
  consentLink: { color: COLORS.accentIndigoGlow, fontWeight: '700', textDecorationLine: 'underline' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'flex-end' },
  modalSheet: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    backgroundColor: COLORS.bgCard,
    borderTopLeftRadius: RADIUS.lg,
    borderTopRightRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: 10,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { color: COLORS.textPrimary, fontSize: 16, fontWeight: '800' },
  closeModalBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.bgPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.bgPrimary,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  countryRowActive: { borderColor: COLORS.gold, backgroundColor: 'rgba(245,158,11,0.14)' },
  countryRowText: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '700' },
  countryRowCode: { color: COLORS.gold, fontSize: 13.5, fontWeight: '800' },
  modalBodyText: { color: COLORS.textSecondary, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  modalCtaBtn: {
    backgroundColor: COLORS.accentIndigo,
    paddingVertical: 12,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    marginTop: 4,
  },
  modalCtaText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' },
});
