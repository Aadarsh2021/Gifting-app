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
  useWindowDimensions,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import CachedImage from '../components/CachedImage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from '../components/LinearGradient';
import AppBackground from '../components/AppBackground';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Svg, { Defs, LinearGradient as SvgGradient, Path, Stop, Circle, Rect } from 'react-native-svg';
import {
  Mail,
  Smartphone,
  UserCircle2,
  ArrowRight,
  Check,
  ChevronDown,
  Crown,
  Lock,
  X,
} from 'lucide-react-native';
import { COLORS, GRADIENTS } from '../theme/tokens';
import { useAppStore, UserProfile } from '../store/useAppStore';
import { INDIAN_LANGUAGES } from '../data/catalog';
import { RootStackParamList } from '../navigation/RootNavigator';
import { authenticateUnified, updateDisplayName } from '../services/api';
import { registerAndSavePushToken } from '../services/notifications';
import { authStyles as styles } from './Auth/styles';
import {
  completeOAuthFromUrl,
  getGoogleOAuthUrl,
  hasNativeGoogleSignin,
  isSupabaseReady,
  isUuid,
  sendPasswordResetEmail,
  sendSupabasePhoneOtp,
  signInWithEmail,
  signInWithGoogleNative,
  signUpWithEmail,
  supabase,
  updateUserPassword,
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
          <Stop offset="0%" stopColor="#F5D08A" />
          <Stop offset="50%" stopColor="#EAB308" />
          <Stop offset="100%" stopColor="#6B21A8" />
        </SvgGradient>
        <SvgGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#FBF6EC" />
          <Stop offset="100%" stopColor="#F5D08A" />
        </SvgGradient>
      </Defs>
      <Circle cx={34} cy={34} r={32} fill="#0E0B16" stroke="url(#crestGrad)" strokeWidth={1.8} />
      <Circle cx={34} cy={34} r={27} fill="none" stroke="rgba(245,208,138,0.16)" strokeWidth={1} />
      <Rect x={19} y={28} width={3.6} height={12} rx={1.8} fill="url(#barGrad)" opacity={0.75} />
      <Rect x={25.5} y={21} width={3.6} height={26} rx={1.8} fill="url(#barGrad)" opacity={0.9} />
      <Rect x={32.2} y={16} width={3.6} height={36} rx={1.8} fill="url(#barGrad)" />
      <Rect x={38.9} y={22} width={3.6} height={24} rx={1.8} fill="url(#barGrad)" opacity={0.9} />
      <Rect x={45.4} y={29} width={3.6} height={10} rx={1.8} fill="url(#barGrad)" opacity={0.75} />
      <Path d="M34 8 L36.4 11.8 L34 14 L31.6 11.8 Z" fill="#F5D08A" />
    </Svg>
  );
}

const ResendOtpButton = memo(function ResendOtpButton({
  initialSeconds,
  onResend,
}: {
  initialSeconds: number;
  onResend: () => Promise<void> | void;
}) {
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
    <TouchableOpacity
      disabled={seconds > 0}
      onPress={() => {
        setSeconds(30);
        void onResend();
      }}
    >
      <Text style={[styles.resendText, seconds > 0 && styles.resendDisabled]}>
        {seconds > 0 ? `Resend in ${seconds}s` : 'Resend code'}
      </Text>
    </TouchableOpacity>
  );
});

interface AuthScreenProps {
  passwordRecovery?: boolean;
  onPasswordRecoveryDone?: () => void;
}

export default function AuthScreen({ passwordRecovery = false, onPasswordRecoveryDone }: AuthScreenProps = {}) {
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
  const [infoMsg, setInfoMsg] = useState('');

  // Email / Password / Recovery states
  const [authView, setAuthView] = useState<'phone' | 'email_signin' | 'email_signup' | 'forgot_password' | 'reset_password'>(
    passwordRecovery ? 'reset_password' : 'phone',
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);

  // Registration onboarding (only when account hasn't completed profile)
  const [step, setStep] = useState<'login' | 'profile'>('login');
  const [displayName, setDisplayName] = useState('');
  const [selectedLang, setSelectedLang] = useState<string>('Hindi');
  const [selectedAvatar, setSelectedAvatar] = useState<string>(AVATAR_PRESETS[0]);
  const [selectedGender, setSelectedGender] = useState<(typeof GENDERS)[number]>('Male');
  const [pendingIdentifier, setPendingIdentifier] = useState('');
  const [pendingUser, setPendingUser] = useState<UserProfile | null>(null);

  useEffect(() => {
    if (passwordRecovery) {
      setStep('login');
      setAuthView('reset_password');
      setErrorMsg('');
      setInfoMsg('Enter your new password to secure your account.');
    }
  }, [passwordRecovery]);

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
      const hasCompletedProfile =
        Boolean(row.gender) ||
        (Boolean(row.name) && !String(row.name).startsWith('User_'));
      const isReturning =
        hasCompletedProfile ||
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
    if (digits.length < 10 || digits.length > 15) {
      setErrorMsg('Enter a valid 10-digit mobile number.');
      return;
    }
    Keyboard.dismiss();
    setErrorMsg('');
    setInfoMsg('');
    const dial = COUNTRY_CODES[countryIdx].code;
    const e164 = `${dial}${digits}`;
    if (isSupabaseReady) {
      setLoading(true);
      try {
        await sendSupabasePhoneOtp(e164);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Could not send OTP. Check your connection.');
        setLoading(false);
        return;
      } finally {
        setLoading(false);
      }
    }
    setOtpSent(true);
  };

  const handleEmailAuth = async () => {
    if (loading) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!acceptedTerms && authView !== 'reset_password') {
      setErrorMsg('Please confirm 18+ Terms & Privacy to continue.');
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    setErrorMsg('');
    setInfoMsg('');

    if (authView === 'reset_password') {
      if (password.length < 6) {
        setErrorMsg('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match.');
        return;
      }
      setLoading(true);
      try {
        await updateUserPassword(password);
        setPassword('');
        setConfirmPassword('');
        setInfoMsg('Password updated successfully.');
        onPasswordRecoveryDone?.();
        await hydrateFromSupabase();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Could not update password.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Enter a valid email address.');
      return;
    }

    if (authView === 'forgot_password') {
      setLoading(true);
      try {
        const redirectUrl =
          Platform.OS === 'web' && typeof window !== 'undefined'
            ? `${window.location.origin}/auth/callback`
            : Platform.OS === 'android'
              ? 'com.lushsoftware.indigo://auth/callback'
              : 'indigo://auth/callback';
        await sendPasswordResetEmail(cleanEmail, redirectUrl);
        setInfoMsg('Password reset link sent to your email.');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to send reset email.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    Keyboard.dismiss();
    setLoading(true);
    try {
      if (authView === 'email_signup') {
        const data = await signUpWithEmail(cleanEmail, password);
        if (!data.session) {
          setInfoMsg('Verification email sent. Please confirm your email, then sign in.');
          setAuthView('email_signin');
          return;
        }
        const supaUser = data.user;
        if (!supaUser?.id) throw new Error('Account creation failed.');
        const uid = Math.floor(100000 + Math.random() * 899999);
        const fallbackProfile: UserProfile = {
          id: supaUser.id,
          uid,
          name: cleanEmail.split('@')[0] || 'Indigo Host',
          language: 'Hindi',
          avatar: AVATAR_PRESETS[0],
          coins: 5000,
          points: 0,
          wealthLevel: 1,
          charmLevel: 1,
          vipDaysLeft: 0,
          isVanityId: false,
        };
        const { profile, isReturning } = await hydrateUserFromSupabase(supaUser.id, fallbackProfile);
        if (isReturning) {
          finishLogin(profile, profile.language);
          return;
        }
        setPendingIdentifier(`email:${cleanEmail}`);
        setPendingUser(profile);
        setDisplayName(profile.name);
        setStep('profile');
      } else {
        const data = await signInWithEmail(cleanEmail, password);
        const supaUser = data.user;
        if (!supaUser?.id) throw new Error('Invalid email or password.');
        const uid = Math.floor(100000 + Math.random() * 899999);
        const fallbackProfile: UserProfile = {
          id: supaUser.id,
          uid,
          name: cleanEmail.split('@')[0] || 'Indigo Host',
          language: 'Hindi',
          avatar: AVATAR_PRESETS[0],
          coins: 5000,
          points: 0,
          wealthLevel: 1,
          charmLevel: 1,
          vipDaysLeft: 0,
          isVanityId: false,
        };
        const { profile, isReturning } = await hydrateUserFromSupabase(supaUser.id, fallbackProfile);
        if (isReturning) {
          finishLogin(profile, profile.language);
          return;
        }
        setPendingIdentifier(`email:${cleanEmail}`);
        setPendingUser(profile);
        setDisplayName(profile.name);
        setStep('profile');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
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
        : `${method.toLowerCase()}:auth`;

    setLoading(true);
    try {
      const res = await authenticateUnified({ identifier, method });
      if (res.isNewUser) {
        setPendingIdentifier(identifier);
        setPendingUser(res.user);
        setDisplayName(res.user.name);
        setStep('profile');
      } else {
        finishLogin(res.user);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to reach authentication server. Please check your connection.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCreateProfile = async () => {
    if (!pendingUser) return;
    Keyboard.dismiss();
    setErrorMsg('');

    const finalName = displayName.trim();
    if (finalName.length < 2) {
      setErrorMsg('Stage name must be at least 2 characters.');
      return;
    }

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
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to save profile.');
        setLoading(false);
        return;
      } finally {
        setLoading(false);
      }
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
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not complete profile setup.');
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

      {/* Atmospheric ambient Royal Purple & Burgundy glow behind crest */}
      <Animated.View pointerEvents="none" style={[styles.ambientOrb, { opacity: glowAnim }]}>
        <LinearGradient
          colors={['rgba(107,33,168,0.28)', 'rgba(40,16,34,0.22)', 'transparent']}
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
          {/* Royal Obsidian Brand Header */}
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
              <Crown size={18} color={COLORS.gold} />
            </View>
            <IndigoCrest size={isShort ? 56 : 68} />
            <Text style={[styles.brand, (isCompact || isShort) && { fontSize: 28, marginTop: 10 }]}>Indigo</Text>
            <Text style={styles.tagline}>
              {step === 'profile'
                ? 'Set up your profile to join the room.'
                : authView === 'reset_password'
                  ? 'Set a new password for your account.'
                  : 'Voice • Live • Chat • PK'}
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
            ) : authView !== 'phone' ? (
              <View style={styles.sectionGap}>
                <View style={styles.welcomeRow}>
                  <Text style={styles.cardHeading}>
                    {authView === 'email_signup'
                      ? 'Create Account'
                      : authView === 'forgot_password'
                        ? 'Forgot Password'
                        : authView === 'reset_password'
                          ? 'Reset Password'
                          : 'Sign In with Email'}
                  </Text>
                  {authView !== 'reset_password' ? (
                    <TouchableOpacity
                      onPress={() => {
                        setAuthView('phone');
                        setErrorMsg('');
                        setInfoMsg('');
                      }}
                    >
                      <Text style={styles.subtleHelperLink}>Use Phone</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                {authView !== 'reset_password' ? (
                  <>
                    <Text style={styles.fieldLabel}>Email address</Text>
                    <View style={styles.phoneBox}>
                      <Mail size={16} color={COLORS.gold} />
                      <TextInput
                        style={styles.phoneInput}
                        value={email}
                        onChangeText={(v) => {
                          setEmail(v);
                          if (errorMsg) setErrorMsg('');
                        }}
                        placeholder="you@example.com"
                        placeholderTextColor={COLORS.textMuted}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                      />
                    </View>
                  </>
                ) : null}

                {authView !== 'forgot_password' ? (
                  <>
                    <Text style={styles.fieldLabel}>
                      {authView === 'reset_password' ? 'New password' : 'Password'}
                    </Text>
                    <View style={styles.phoneBox}>
                      <Lock size={16} color={COLORS.gold} />
                      <TextInput
                        style={styles.phoneInput}
                        value={password}
                        onChangeText={(v) => {
                          setPassword(v);
                          if (errorMsg) setErrorMsg('');
                        }}
                        placeholder="At least 6 characters"
                        placeholderTextColor={COLORS.textMuted}
                        secureTextEntry
                        autoCapitalize="none"
                      />
                    </View>
                  </>
                ) : null}

                {authView === 'reset_password' ? (
                  <>
                    <Text style={styles.fieldLabel}>Confirm new password</Text>
                    <View style={styles.phoneBox}>
                      <Lock size={16} color={COLORS.gold} />
                      <TextInput
                        style={styles.phoneInput}
                        value={confirmPassword}
                        onChangeText={(v) => {
                          setConfirmPassword(v);
                          if (errorMsg) setErrorMsg('');
                        }}
                        placeholder="Re-enter password"
                        placeholderTextColor={COLORS.textMuted}
                        secureTextEntry
                        autoCapitalize="none"
                      />
                    </View>
                  </>
                ) : null}

                {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}
                {infoMsg ? <Text style={styles.infoText}>{infoMsg}</Text> : null}

                <TouchableOpacity activeOpacity={0.9} disabled={loading} onPress={handleEmailAuth}>
                  <LinearGradient
                    colors={GRADIENTS.goldHighlight}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.primaryCta}
                  >
                    {loading ? (
                      <ActivityIndicator color={COLORS.bgPrimary} />
                    ) : (
                      <>
                        <Text style={styles.primaryCtaText}>
                          {authView === 'email_signup'
                            ? 'Create Account'
                            : authView === 'forgot_password'
                              ? 'Send Reset Link'
                              : authView === 'reset_password'
                                ? 'Update Password'
                                : 'Sign In'}
                        </Text>
                        <ArrowRight size={17} color={COLORS.bgPrimary} />
                      </>
                    )}
                  </LinearGradient>
                </TouchableOpacity>

                {authView !== 'reset_password' ? (
                  <View style={styles.otpFooterRow}>
                    <TouchableOpacity
                      onPress={() => {
                        setErrorMsg('');
                        setInfoMsg('');
                        setAuthView(authView === 'email_signup' ? 'email_signin' : 'email_signup');
                      }}
                    >
                      <Text style={styles.changeNumber}>
                        {authView === 'email_signup' ? 'Already have an account? Sign In' : 'New here? Create Account'}
                      </Text>
                    </TouchableOpacity>
                    {authView === 'email_signin' ? (
                      <TouchableOpacity
                        onPress={() => {
                          setErrorMsg('');
                          setInfoMsg('');
                          setAuthView('forgot_password');
                        }}
                      >
                        <Text style={styles.resendText}>Forgot password?</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ) : null}
              </View>
            ) : (
              <>
                <TouchableOpacity
                  style={styles.googleHeroBtn}
                  disabled={loading}
                  onPress={() => handleAuth('Google')}
                >
                  <UserCircle2 size={18} color={COLORS.bgPrimary} />
                  <Text style={styles.googleHeroText}>Continue with Google</Text>
                </TouchableOpacity>

                <View style={styles.dividerRow}>
                  <View style={styles.dividerLine} />
                  <Text style={styles.dividerText}>or continue with phone</Text>
                  <View style={styles.dividerLine} />
                </View>

                <View style={styles.phoneHeaderRow}>
                  <Text style={styles.fieldLabel}>Phone number</Text>
                </View>

                <View style={styles.phoneBox}>
                  <TouchableOpacity
                    style={styles.countryBtn}
                    onPress={() => setCountryPickerOpen(true)}
                  >
                    <Text style={styles.flagText}>{country.flag}</Text>
                    <Text style={styles.prefix}>{country.code}</Text>
                    <ChevronDown size={13} color={COLORS.textSecondary} />
                  </TouchableOpacity>
                  <TextInput
                    style={styles.phoneInput}
                    value={phone}
                    onChangeText={(v) => {
                      setPhone(v.replace(/[^\d\s]/g, ''));
                      if (errorMsg) setErrorMsg('');
                    }}
                    placeholder="Enter mobile number"
                    placeholderTextColor={COLORS.textMuted}
                    keyboardType="phone-pad"
                    maxLength={14}
                  />
                  {phone ? (
                    <TouchableOpacity
                      onPress={() => setPhone('')}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <X size={14} color={COLORS.textMuted} />
                    </TouchableOpacity>
                  ) : null}
                </View>

                {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}
                {infoMsg ? <Text style={styles.infoText}>{infoMsg}</Text> : null}

                {otpSent ? (
                  <View style={styles.sectionGap}>
                    <View style={styles.otpHeaderRow}>
                      <Text style={styles.otpSentLabel}>
                        Code sent to {country.code} ••••{maskedPhone.slice(-4)}
                      </Text>
                    </View>

                    <TextInput
                      value={otp}
                      onChangeText={(v) => {
                        setOtp(v.replace(/\D/g, '').slice(0, 6));
                        if (errorMsg) setErrorMsg('');
                      }}
                      placeholder="Enter 6-digit code"
                      placeholderTextColor={COLORS.textMuted}
                      keyboardType="number-pad"
                      textContentType="oneTimeCode"
                      autoComplete="sms-otp"
                      autoFocus
                      maxLength={6}
                      style={styles.otpInputBox}
                    />

                    <TouchableOpacity activeOpacity={0.9} disabled={loading} onPress={() => handleAuth('OTP')}>
                      <LinearGradient
                        colors={GRADIENTS.goldHighlight}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.primaryCta}
                      >
                        {loading ? (
                          <ActivityIndicator color={COLORS.bgPrimary} />
                        ) : (
                          <>
                            <Text style={styles.primaryCtaText}>Verify &amp; Continue</Text>
                            <ArrowRight size={17} color={COLORS.bgPrimary} />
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
                      <ResendOtpButton initialSeconds={30} onResend={handleRequestOtp} />
                    </View>
                  </View>
                ) : (
                  <TouchableOpacity
                    activeOpacity={0.9}
                    disabled={loading}
                    onPress={handleRequestOtp}
                    style={styles.secondaryOutlineBtn}
                  >
                    {loading ? (
                      <ActivityIndicator color={COLORS.gold} />
                    ) : (
                      <>
                        <Smartphone size={16} color={COLORS.gold} />
                        <Text style={styles.secondaryOutlineText}>Continue with Phone</Text>
                      </>
                    )}
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  style={styles.socialBtn}
                  disabled={loading}
                  onPress={() => {
                    setErrorMsg('');
                    setInfoMsg('');
                    setAuthView('email_signin');
                  }}
                >
                  <Mail size={16} color={COLORS.gold} />
                  <Text style={styles.socialText}>Sign in or Sign up with Email</Text>
                </TouchableOpacity>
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
