import React, { memo, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  ScrollView,
  Modal,
  Keyboard,
  Platform,
  ActivityIndicator,
  Animated,
  Linking,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import CachedImage from '../components/CachedImage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from '../components/LinearGradient';
import AppBackground from '../components/AppBackground';
import { APP_THEMES } from '../theme/tokens';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Svg, { Defs, LinearGradient as SvgGradient, Path, Stop, Circle, Rect } from 'react-native-svg';
import {
  Smartphone,
  UserCircle2,
  ArrowRight,
  Check,
  ChevronDown,
  X,
} from 'lucide-react-native';
import { COLORS, RADIUS } from '../theme/tokens';
import { useAppStore, UserProfile } from '../store/useAppStore';
import { INDIAN_LANGUAGES } from '../data/catalog';
import { RootStackParamList } from '../navigation/RootNavigator';
import { authenticateUnified, updateDisplayName } from '../services/api';
import { registerAndSavePushToken } from '../services/notifications';
import {
  completeOAuthFromUrl,
  getGoogleOAuthUrl,
  hasNativeGoogleSignin,
  isSupabaseReady,
  isUuid,
  sendSupabasePhoneOtp,
  signInWithGoogleNative,
  supabase,
  verifySupabasePhoneOtp,
} from '../services/supabase';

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

function IndigoCrest({ size = 68 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 68 68">
      <Defs>
        <SvgGradient id="crestGrad" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0%" stopColor="#FDE68A" />
          <Stop offset="50%" stopColor="#818CF8" />
          <Stop offset="100%" stopColor="#EC4899" />
        </SvgGradient>
        <SvgGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#FFF7ED" />
          <Stop offset="100%" stopColor="#F5D08A" />
        </SvgGradient>
      </Defs>
      <Circle cx={34} cy={34} r={32} fill="#0D0F18" stroke="url(#crestGrad)" strokeWidth={1.6} />
      <Circle cx={34} cy={34} r={27} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={1} />
      <Rect x={19} y={28} width={3.6} height={12} rx={1.8} fill="url(#barGrad)" opacity={0.7} />
      <Rect x={25.5} y={21} width={3.6} height={26} rx={1.8} fill="url(#barGrad)" opacity={0.9} />
      <Rect x={32.2} y={16} width={3.6} height={36} rx={1.8} fill="url(#barGrad)" />
      <Rect x={38.9} y={22} width={3.6} height={24} rx={1.8} fill="url(#barGrad)" opacity={0.9} />
      <Rect x={45.4} y={29} width={3.6} height={10} rx={1.8} fill="url(#barGrad)" opacity={0.7} />
      <Path d="M34 9 L36.2 12.2 L34 14 L31.8 12.2 Z" fill="#F5D08A" />
    </Svg>
  );
}

const ResendOtpButton = memo(function ResendOtpButton({ initialSeconds }: { initialSeconds: number }) {
  const [seconds, setSeconds] = useState(initialSeconds);

  useEffect(() => {
    setSeconds(initialSeconds);
  }, [initialSeconds]);

  useEffect(() => {
    if (seconds <= 0) return;
    const t = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [seconds]);

  return (
    <TouchableOpacity disabled={seconds > 0} onPress={() => setSeconds(30)}>
      <Text style={[styles.resendText, seconds > 0 && styles.resendDisabled]}>
        {seconds > 0 ? `Resend in ${seconds}s` : 'Resend code'}
      </Text>
    </TouchableOpacity>
  );
});

export default function AuthScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { setUser, setActiveLanguage, hydrateFromSupabase, syncProfileToSupabase } = useAppStore();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const [countryIdx, setCountryIdx] = useState(0);
  const [phone, setPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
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
  const [pendingIdentifier, setPendingIdentifier] = useState('');
  const [pendingUser, setPendingUser] = useState<UserProfile | null>(null);
  const [offlineFallback, setOfflineFallback] = useState(false);

  const glowAnim = useRef(new Animated.Value(0.65)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, { toValue: 1, duration: 2200, useNativeDriver: true }),
        Animated.timing(glowAnim, { toValue: 0.65, duration: 2200, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [glowAnim]);

  const hydrateUserFromSupabase = async (
    supaUserId: string | undefined,
    fallback: UserProfile,
  ): Promise<{ profile: UserProfile; isReturning: boolean }> => {
    if (!supabase || !isUuid(supaUserId)) {
      return { profile: fallback, isReturning: false };
    }
    try {
      const { data: row } = await supabase
        .from('users')
        .select('*')
        .eq('id', supaUserId)
        .maybeSingle();
      if (!row) return { profile: fallback, isReturning: false };

      const createdAtMs = row.created_at ? new Date(String(row.created_at)).getTime() : Date.now();
      const isReturning =
        Date.now() - createdAtMs > 60_000 ||
        Number(row.wealth_xp ?? 0) > 0 ||
        Number(row.charm_xp ?? 0) > 0;

      const vipExp = row.vip_expires_at ? new Date(String(row.vip_expires_at)).getTime() : 0;
      const vipDaysLeft =
        vipExp > Date.now() ? Math.max(1, Math.ceil((vipExp - Date.now()) / 86_400_000)) : 3;

      return {
        isReturning,
        profile: {
          id: String(row.id),
          uid: Number(row.uid ?? fallback.uid),
          name: String(row.name || fallback.name),
          language: String(row.language || fallback.language),
          city: row.city ? String(row.city) : 'Mumbai, IN',
          avatar: (row.avatar_url ? String(row.avatar_url) : undefined) || fallback.avatar,
          gender:
            row.gender === 'Male' || row.gender === 'Female' || row.gender === 'Other'
              ? row.gender
              : undefined,
          coins: Number(row.coins ?? fallback.coins),
          points: Number(row.points ?? fallback.points),
          wealthLevel: Math.max(1, Math.floor(Number(row.wealth_xp ?? 0) / 1000) + 1),
          charmLevel: Math.max(1, Math.floor(Number(row.charm_xp ?? 0) / 1000) + 1),
          vipDaysLeft,
          isVanityId: Boolean(row.is_vanity_id),
          kycStatus: String(row.kyc_status || 'pending'),
        },
      };
    } catch {
      return { profile: fallback, isReturning: false };
    }
  };

  useEffect(() => {
    const handleDeepLink = async (url: string | null) => {
      if (!url) return;
      const hasAuthCallback =
        url.includes('auth/callback') ||
        url.includes('access_token=') ||
        url.includes('code=') ||
        url.includes('error_description=');
      if (!hasAuthCallback) return;
      setLoading(true);
      setErrorMsg('');
      try {
        const data = await completeOAuthFromUrl(url);
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          window.history.replaceState({}, '', '/');
        }
        const supaUser = data?.user;
        if (!supaUser?.id) {
          throw new Error('Google sign-in failed to establish a session.');
        }
        const emailName = supaUser?.email?.split('@')[0] || 'Google_Host';
        const metaName =
          (supaUser?.user_metadata?.full_name as string | undefined) ||
          (supaUser?.user_metadata?.name as string | undefined) ||
          emailName;
        const uid = Math.floor(100000 + Math.random() * 899999);
        const fallbackProfile: UserProfile = {
          id: supaUser?.id ?? `user-${uid}`,
          uid,
          name: metaName,
          language: 'Hindi',
          avatar: (supaUser?.user_metadata?.avatar_url as string | undefined) || AVATAR_PRESETS[0],
          coins: 5000,
          points: 12500,
          wealthLevel: 1,
          charmLevel: 1,
          vipDaysLeft: 3,
          isVanityId: false,
        };
        const { profile, isReturning } = await hydrateUserFromSupabase(supaUser?.id, fallbackProfile);
        if (isReturning) {
          finishLogin(profile, profile.language);
          return;
        }
        setPendingIdentifier(`google:${supaUser?.id ?? uid}`);
        setPendingUser(profile);
        setDisplayName(profile.name);
        setStep('profile');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Google sign-in failed.');
      } finally {
        setLoading(false);
      }
    };

    void Linking.getInitialURL().then(handleDeepLink);
    const sub = Linking.addEventListener('url', (event) => {
      void handleDeepLink(event.url);
    });
    return () => sub.remove();
  }, []);

  const finishLogin = (profile: UserProfile, langOverride?: string) => {
    Keyboard.dismiss();
    setActiveLanguage(langOverride || 'All');
    setUser(profile);
    if (isUuid(profile.id)) {
      void hydrateFromSupabase();
      void registerAndSavePushToken(profile.id);
    }
    navigation.replace('MainTabs');
  };

  const handleRequestOtp = async () => {
    if (loading) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!acceptedTerms) {
      setErrorMsg('Please confirm 18+ Terms & Privacy to continue.');
      return;
    }
    const digits = phone.replace(/\D/g, '');
    if (digits.length > 0 && (digits.length < 10 || digits.length > 15)) {
      setErrorMsg('Enter a valid 10-digit mobile number.');
      return;
    }
    Keyboard.dismiss();
    setErrorMsg('');
    const dial = COUNTRY_CODES[countryIdx].code;
    const e164 = `${dial}${digits || '9820477190'}`;
    if (isSupabaseReady) {
      setLoading(true);
      try {
        await sendSupabasePhoneOtp(e164);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Could not send OTP.');
        setLoading(false);
        return;
      } finally {
        setLoading(false);
      }
    }
    setOtpSent(true);
  };

  const handleAuth = async (method: 'OTP' | 'Google' | 'Apple') => {
    if (loading) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!acceptedTerms) {
      setErrorMsg('Please confirm 18+ Terms & Privacy to continue.');
      return;
    }
    const digits = phone.replace(/\D/g, '');
    if (method === 'OTP' && ((isSupabaseReady && otp.trim().length < 4) || (otp.length > 0 && otp.length < 4))) {
      setErrorMsg('Enter at least 4 digits for the verification code.');
      return;
    }
    Keyboard.dismiss();
    setErrorMsg('');

    const dial = COUNTRY_CODES[countryIdx].code;
    const e164 = `${dial}${digits || '9820477190'}`;

    if (method === 'Google' && isSupabaseReady) {
      setLoading(true);
      try {
        if (hasNativeGoogleSignin) {
          const data = await signInWithGoogleNative();
          const supaUser = data?.user;
          if (!supaUser?.id) {
            throw new Error('Google sign-in cancelled or no user returned.');
          }
          const emailName = supaUser?.email?.split('@')[0] || 'Google_Host';
          const metaName =
            (supaUser?.user_metadata?.full_name as string | undefined) ||
            (supaUser?.user_metadata?.name as string | undefined) ||
            emailName;
          const uid = Math.floor(100000 + Math.random() * 899999);
          const fallbackProfile: UserProfile = {
            id: supaUser?.id ?? `user-${uid}`,
            uid,
            name: metaName,
            language: 'Hindi',
            avatar: (supaUser?.user_metadata?.avatar_url as string | undefined) || AVATAR_PRESETS[0],
            coins: 5000,
            points: 12500,
            wealthLevel: 1,
            charmLevel: 1,
            vipDaysLeft: 3,
            isVanityId: false,
          };
          const { profile, isReturning } = await hydrateUserFromSupabase(supaUser?.id, fallbackProfile);
          if (isReturning) {
            finishLogin(profile, profile.language);
            return;
          }
          setPendingIdentifier(`google:${supaUser?.id ?? uid}`);
          setPendingUser(profile);
          setDisplayName(profile.name);
          setStep('profile');
          return;
        }
        const redirectUrl =
          Platform.OS === 'web' && typeof window !== 'undefined'
            ? `${window.location.origin}/auth/callback`
            : Platform.OS === 'android'
              ? 'com.lushsoftware.indigo://auth/callback'
              : 'indigo://auth/callback';
        const oauthUrl = await getGoogleOAuthUrl(redirectUrl);
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          window.location.assign(oauthUrl);
          return;
        }
        await Linking.openURL(oauthUrl);
        return;
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Google sign-in failed.');
        return;
      } finally {
        setLoading(false);
      }
    }

    if (method === 'OTP' && isSupabaseReady) {
      setLoading(true);
      try {
        const verified = await verifySupabasePhoneOtp(e164, otp || '123456');
        const supaId = verified.user?.id;
        if (supaId) {
          const uid = Math.floor(100000 + Math.random() * 899999);
          const fallbackProfile: UserProfile = {
            id: supaId,
            uid,
            name: `User_${(digits || '7190').slice(-4)}`,
            language: 'Hindi',
            avatar: AVATAR_PRESETS[0],
            coins: 5000,
            points: 12500,
            wealthLevel: 1,
            charmLevel: 1,
            vipDaysLeft: 3,
            isVanityId: false,
          };
          const { profile, isReturning } = await hydrateUserFromSupabase(supaId, fallbackProfile);
          if (isReturning) {
            finishLogin(profile, profile.language);
            return;
          }
          setPendingIdentifier(`phone:${e164}`);
          setPendingUser(profile);
          setDisplayName(profile.name);
          setStep('profile');
          return;
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Invalid or expired OTP.');
        setLoading(false);
        return;
      } finally {
        setLoading(false);
      }
    }

    const identifier =
      method === 'OTP'
        ? `phone:${e164}`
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
    Keyboard.dismiss();
    setErrorMsg('');

    const finalName = displayName.trim() || pendingUser.name;
    const completedProfile: UserProfile = {
      ...pendingUser,
      name: finalName,
      language: selectedLang,
      avatar: selectedAvatar,
      gender: selectedGender,
    };

    if (isUuid(pendingUser.id)) {
      setLoading(true);
      try {
        setUser(completedProfile);
        await syncProfileToSupabase({
          name: finalName,
          language: selectedLang,
          avatar: selectedAvatar,
          gender: selectedGender,
        });
      } catch {
        // Non-fatal fallback
      } finally {
        setLoading(false);
      }
      finishLogin(completedProfile, selectedLang);
      return;
    }

    if (offlineFallback) {
      finishLogin(completedProfile, selectedLang);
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
        },
        selectedLang,
      );
    } catch {
      finishLogin(completedProfile, selectedLang);
    } finally {
      setLoading(false);
    }
  };

  const country = COUNTRY_CODES[countryIdx];
  const isCompact = width < 360;
  const isShort = height < 660;
  const horizontalPad = width >= 600 ? 32 : isCompact ? 16 : 22;
  const maskedPhone = phone.replace(/\D/g, '') || '9820477190';

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <AppBackground />

      {/* Atmospheric ambient aurora glow behind crest */}
      <Animated.View pointerEvents="none" style={[styles.ambientOrb, { opacity: glowAnim }]}>
        <LinearGradient
          colors={['rgba(79,70,229,0.22)', 'rgba(236,72,153,0.1)', 'transparent']}
          style={styles.ambientOrbInner}
        />
      </Animated.View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top + 22, 36),
            paddingBottom: Math.max(insets.bottom + 24, 32),
            paddingHorizontal: horizontalPad,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.innerShell}>
          {/* Editorial Brand Header */}
          <View style={styles.header}>
            <IndigoCrest size={isShort ? 56 : 68} />
            <Text style={[styles.brand, (isCompact || isShort) && { fontSize: 28, marginTop: 10 }]}>Indigo</Text>
            <Text style={styles.tagline}>
              {step === 'profile'
                ? 'Set up your profile to join the room.'
                : 'Live voice rooms, battles & late-night company.'}
            </Text>
          </View>

          {/* Elevated Velvet Surface */}
          <View style={styles.card}>
            {step === 'profile' ? (
              <View style={styles.sectionGap}>
                <View style={styles.welcomeRow}>
                  <Text style={styles.cardHeading}>Create profile</Text>
                  <Text style={styles.bonusText}>+5,000 coins</Text>
                </View>

                <Text style={styles.fieldLabel}>Avatar</Text>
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
                        onPress={() => {
                          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                          setSelectedAvatar(uri);
                        }}
                        style={[styles.presetAvatarWrap, active && styles.presetAvatarActive]}
                      >
                        <CachedImage source={uri} style={styles.presetAvatarImg} />
                        {active ? (
                          <View style={styles.presetCheck}>
                            <Check size={9} color="#06070B" />
                          </View>
                        ) : null}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                <Text style={styles.fieldLabel}>Stage name</Text>
                <TextInput
                  style={styles.inputField}
                  value={displayName}
                  onChangeText={setDisplayName}
                  placeholder="How people see you"
                  placeholderTextColor="#5C6478"
                  maxLength={24}
                />

                <Text style={styles.fieldLabel}>Gender</Text>
                <View style={styles.segmentedControl}>
                  {GENDERS.map((g) => {
                    const active = selectedGender === g;
                    return (
                      <TouchableOpacity
                        key={g}
                        onPress={() => setSelectedGender(g)}
                        style={[styles.segmentItem, active && styles.segmentItemActive]}
                      >
                        <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                          {g}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.fieldLabel}>Language</Text>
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
                        <Text style={[styles.langText, active && styles.langTextActive]}>{lang}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

                <TouchableOpacity
                  activeOpacity={0.9}
                  disabled={loading}
                  onPress={handleCreateProfile}
                  style={{ marginTop: 4 }}
                >
                  <LinearGradient
                    colors={['#FDE68A', '#E5A93C']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.primaryCta}
                  >
                    {loading ? (
                      <ActivityIndicator color="#06070B" />
                    ) : (
                      <>
                        <Text style={styles.primaryCtaText}>Enter Indigo</Text>
                        <ArrowRight size={17} color="#06070B" />
                      </>
                    )}
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <View style={styles.phoneHeaderRow}>
                  <Text style={styles.fieldLabel}>Phone number</Text>
                  {!phone && !otpSent ? (
                    <TouchableOpacity onPress={() => setPhone('9820477190')}>
                      <Text style={styles.subtleHelperLink}>Use demo</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                <View style={styles.phoneBox}>
                  <TouchableOpacity
                    style={styles.countryBtn}
                    onPress={() => setCountryPickerOpen(true)}
                  >
                    <Text style={styles.flagText}>{country.flag}</Text>
                    <Text style={styles.prefix}>{country.code}</Text>
                    <ChevronDown size={13} color="#9CA3AF" />
                  </TouchableOpacity>
                  <TextInput
                    style={styles.phoneInput}
                    value={phone}
                    onChangeText={(v) => {
                      setPhone(v.replace(/[^\d\s]/g, ''));
                      if (errorMsg) setErrorMsg('');
                    }}
                    placeholder="98204 77190"
                    placeholderTextColor="#4B5565"
                    keyboardType="phone-pad"
                    maxLength={14}
                  />
                  {phone ? (
                    <TouchableOpacity
                      onPress={() => setPhone('')}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <X size={14} color="#6B7280" />
                    </TouchableOpacity>
                  ) : null}
                </View>

                {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

                {otpSent ? (
                  <View style={styles.sectionGap}>
                    <View style={styles.otpHeaderRow}>
                      <Text style={styles.otpSentLabel}>
                        Code sent to {country.code} ••••{maskedPhone.slice(-4)}
                      </Text>
                      <TouchableOpacity
                        onPress={() => {
                          setOtp('123456');
                          setErrorMsg('');
                        }}
                      >
                        <Text style={styles.subtleHelperLink}>Autofill demo</Text>
                      </TouchableOpacity>
                    </View>

                    <TextInput
                      value={otp}
                      onChangeText={(v) => {
                        setOtp(v.replace(/\D/g, '').slice(0, 6));
                        if (errorMsg) setErrorMsg('');
                      }}
                      placeholder="Enter 6-digit code"
                      placeholderTextColor="#4B5565"
                      keyboardType="number-pad"
                      textContentType="oneTimeCode"
                      autoComplete="sms-otp"
                      autoFocus
                      maxLength={6}
                      style={styles.otpInputBox}
                    />

                    <TouchableOpacity activeOpacity={0.9} disabled={loading} onPress={() => handleAuth('OTP')}>
                      <LinearGradient
                        colors={['#FDE68A', '#E5A93C']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.primaryCta}
                      >
                        {loading ? (
                          <ActivityIndicator color="#06070B" />
                        ) : (
                          <>
                            <Text style={styles.primaryCtaText}>Verify &amp; Continue</Text>
                            <ArrowRight size={17} color="#06070B" />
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
                      <ResendOtpButton initialSeconds={30} />
                    </View>
                  </View>
                ) : (
                  <TouchableOpacity activeOpacity={0.9} onPress={handleRequestOtp}>
                    <LinearGradient
                      colors={['#FDE68A', '#E5A93C']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.primaryCta}
                    >
                      <Text style={styles.primaryCtaText}>Continue</Text>
                      <ArrowRight size={17} color="#06070B" />
                    </LinearGradient>
                  </TouchableOpacity>
                )}

                <View style={styles.dividerRow}>
                  <View style={styles.dividerLine} />
                  <Text style={styles.dividerText}>or</Text>
                  <View style={styles.dividerLine} />
                </View>

                <View style={styles.socialRow}>
                  <TouchableOpacity
                    style={styles.socialBtn}
                    disabled={loading}
                    onPress={() => handleAuth('Google')}
                  >
                    <UserCircle2 size={16} color="#E5E7EB" />
                    <Text style={styles.socialText}>Google</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.socialBtn}
                    disabled={loading}
                    onPress={() => handleAuth('Apple')}
                  >
                    <Smartphone size={16} color="#E5E7EB" />
                    <Text style={styles.socialText}>Apple</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>

          {/* Terms Row */}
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
              {acceptedTerms ? <Check size={10} color="#06070B" /> : null}
            </TouchableOpacity>
            <Text style={styles.consentText}>
              18+ only. I accept the{' '}
              <Text style={styles.consentLink} onPress={() => setTermsOpen(true)}>
                Terms &amp; Privacy
              </Text>
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* Country Code Picker Modal */}
      <Modal
        visible={countryPickerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setCountryPickerOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalSheet,
              {
                maxHeight: Math.min(Math.round(height * 0.75), 460),
                paddingBottom: Math.max(insets.bottom + 16, 22),
              },
            ]}
          >
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Country Code</Text>
              <TouchableOpacity
                onPress={() => setCountryPickerOpen(false)}
                style={styles.closeModalBtn}
              >
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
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
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* 18+ Terms & Privacy Modal */}
      <Modal
        visible={termsOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setTermsOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalSheet,
              {
                maxHeight: Math.min(Math.round(height * 0.72), 400),
                paddingBottom: Math.max(insets.bottom + 16, 22),
              },
            ]}
          >
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Terms &amp; Privacy</Text>
              <TouchableOpacity onPress={() => setTermsOpen(false)} style={styles.closeModalBtn}>
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.modalBodyText}>
                Indigo is an 18+ voice &amp; gifting community. Under DPDP guidelines, you can delete your account anytime from Me → Delete.
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.modalCtaBtn} onPress={() => setTermsOpen(false)}>
              <Text style={styles.modalCtaText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#05060A' },
  ambientOrb: {
    position: 'absolute',
    top: -110,
    alignSelf: 'center',
    width: 380,
    height: 380,
    borderRadius: 190,
  },
  ambientOrbInner: {
    flex: 1,
    borderRadius: 190,
  },
  scrollContent: { flexGrow: 1, justifyContent: 'center' },
  innerShell: { width: '100%', maxWidth: 410, alignSelf: 'center', gap: 22 },
  header: { alignItems: 'center' },
  brand: {
    color: '#F8FAFC',
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -0.6,
    marginTop: 14,
  },
  tagline: {
    color: '#94A3B8',
    fontSize: 13.5,
    marginTop: 4,
    fontWeight: '500',
    textAlign: 'center',
  },
  card: {
    backgroundColor: '#0D0F18',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    padding: 20,
    gap: 13,
  },
  sectionGap: { gap: 11 },
  welcomeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardHeading: { color: '#F8FAFC', fontSize: 17, fontWeight: '700', letterSpacing: -0.2 },
  bonusText: { color: '#F5D08A', fontSize: 12.5, fontWeight: '700' },
  phoneHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: -4 },
  fieldLabel: { color: '#94A3B8', fontSize: 12, fontWeight: '600' },
  subtleHelperLink: { color: '#F5D08A', fontSize: 12, fontWeight: '600' },
  phoneBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#151824',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    paddingHorizontal: 13,
    paddingVertical: 13,
    gap: 10,
  },
  countryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingRight: 10,
    borderRightWidth: 1,
    borderRightColor: 'rgba(255,255,255,0.08)',
  },
  flagText: { fontSize: 15 },
  prefix: { color: '#F8FAFC', fontSize: 14, fontWeight: '700' },
  phoneInput: { flex: 1, color: '#F8FAFC', fontSize: 15.5, fontWeight: '600', padding: 0 },
  errorText: { color: '#F87171', fontSize: 12, fontWeight: '500', marginTop: -2 },
  otpHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  otpSentLabel: { color: '#94A3B8', fontSize: 12, fontWeight: '500', flexShrink: 1 },
  otpInputBox: {
    height: 52,
    borderRadius: 14,
    backgroundColor: '#151824',
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.35)',
    color: '#F8FAFC',
    fontSize: 19,
    fontWeight: '700',
    letterSpacing: 6,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
    paddingHorizontal: 14,
  },
  otpFooterRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 2 },
  changeNumber: { color: '#94A3B8', fontSize: 12.5, fontWeight: '500' },
  resendText: { color: '#F5D08A', fontSize: 12.5, fontWeight: '600' },
  resendDisabled: { color: '#64748B' },
  avatarPickerRow: { gap: 10, paddingVertical: 2 },
  presetAvatarWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    padding: 2,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  presetAvatarActive: { borderColor: '#F5D08A' },
  presetAvatarImg: { width: '100%', height: '100%', borderRadius: 22 },
  presetCheck: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#F5D08A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputField: {
    backgroundColor: '#151824',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '600',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  segmentedControl: {
    flexDirection: 'row',
    backgroundColor: '#151824',
    borderRadius: 12,
    padding: 3,
    gap: 3,
  },
  segmentItem: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: 'center',
  },
  segmentItemActive: { backgroundColor: '#23283B' },
  segmentText: { color: '#94A3B8', fontSize: 12.5, fontWeight: '600' },
  segmentTextActive: { color: '#F8FAFC', fontWeight: '700' },
  langChip: {
    backgroundColor: '#151824',
    borderRadius: RADIUS.full,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  langChipActive: { backgroundColor: '#F5D08A' },
  langText: { color: '#94A3B8', fontSize: 12, fontWeight: '600' },
  langTextActive: { color: '#06070B', fontWeight: '700' },
  primaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 15,
    borderRadius: RADIUS.full,
  },
  primaryCtaText: { color: '#06070B', fontSize: 15, fontWeight: '800', letterSpacing: -0.1 },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 2 },
  dividerLine: { flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.06)' },
  dividerText: { color: '#64748B', fontSize: 11.5, fontWeight: '500' },
  socialRow: { flexDirection: 'row', gap: 10 },
  socialBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#151824',
    borderRadius: RADIUS.full,
    paddingVertical: 12,
  },
  socialText: { color: '#E5E7EB', fontSize: 13.5, fontWeight: '600' },
  consentRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  checkbox: {
    width: 16,
    height: 16,
    borderRadius: 5,
    borderWidth: 1.4,
    borderColor: '#64748B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: { backgroundColor: '#F5D08A', borderColor: '#F5D08A' },
  consentText: { color: '#64748B', fontSize: 12 },
  consentLink: { color: '#CBD5E1', fontWeight: '600' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(11, 15, 25, 0.85)', justifyContent: 'flex-end' },
  modalSheet: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    backgroundColor: '#11131D',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 20,
    paddingTop: 10,
    gap: 10,
  },
  modalHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignSelf: 'center',
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { color: '#F8FAFC', fontSize: 16, fontWeight: '700' },
  closeModalBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#1B1F2E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#171A26',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
  },
  countryRowActive: { backgroundColor: 'rgba(245,208,138,0.12)' },
  countryRowText: { color: '#F8FAFC', fontSize: 14, fontWeight: '600' },
  countryRowCode: { color: '#F5D08A', fontSize: 13.5, fontWeight: '700' },
  modalBodyText: { color: '#94A3B8', fontSize: 13.5, lineHeight: 20 },
  modalCtaBtn: {
    backgroundColor: '#F5D08A',
    paddingVertical: 13,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    marginTop: 6,
  },
  modalCtaText: { color: '#06070B', fontSize: 14, fontWeight: '800' },
});
