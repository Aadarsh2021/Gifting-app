import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
} from 'react-native';
import { LinearGradient } from '../components/LinearGradient';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  AudioWaveform,
  Phone,
  Mic,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
} from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { INDIAN_LANGUAGES } from '../data/catalog';
import { AppLanguage } from '../types';
import { useAppStore } from '../store/useAppStore';
import { RootStackParamList } from '../navigation/RootNavigator';

const LANG_NATIVE: Record<AppLanguage, string> = {
  Hindi: 'हिन्दी',
  Telugu: 'తెలుగు',
  Tamil: 'தமிழ்',
  Punjabi: 'ਪੰਜਾਬੀ',
  Marathi: 'मराठी',
  Bengali: 'বাংলা',
  Gujarati: 'ગુજરાતી',
  Kannada: 'ಕನ್ನಡ',
};

export default function AuthScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { setUser, setActiveLanguage } = useAppStore();
  const [phone, setPhone] = useState('');
  const [selectedLang, setSelectedLang] = useState<AppLanguage>('Hindi');
  const [voiceVerified, setVoiceVerified] = useState(true);

  const handleLogin = (method: 'OTP' | 'Google' | 'Apple') => {
    const uid = Math.floor(100000 + Math.random() * 899999);
    setActiveLanguage(selectedLang);
    setUser({
      id: `user-${uid}`,
      uid,
      name: phone ? `User_${phone.slice(-4)}` : `${method}_Host`,
      language: selectedLang,
      coins: 5000,
      points: 12500,
      wealthLevel: 4,
      charmLevel: 3,
      vipDaysLeft: 30,
      isVanityId: true,
    });
    navigation.replace('MainTabs');
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Glowing Brand Header */}
      <View style={styles.brandRow}>
        <LinearGradient
          colors={[COLORS.accentIndigoGlow, COLORS.accentMagenta]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.logoBadge}
        >
          <AudioWaveform size={26} color="#FFFFFF" />
        </LinearGradient>
        <View>
          <View style={styles.titleLine}>
            <Text style={styles.brand}>VibeCast</Text>
            <View style={styles.liveChip}>
              <Sparkles size={10} color={COLORS.gold} />
              <Text style={styles.liveChipText}>LIVE AUDIO</Text>
            </View>
          </View>
          <Text style={styles.sub}>15–30 Seat Voice Rooms • 75% Host Split • Instant UPI</Text>
        </View>
      </View>

      {/* 2-Column 8-Language Selector */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionLabel}>Choose Your Party Language</Text>
        <Text style={styles.sectionHint}>8 Indian Languages</Text>
      </View>

      <View style={styles.langGrid}>
        {INDIAN_LANGUAGES.map((lang) => {
          const active = selectedLang === lang;
          return (
            <TouchableOpacity
              key={lang}
              activeOpacity={0.85}
              onPress={() => setSelectedLang(lang)}
              style={[styles.langCard, active && styles.langCardActive]}
            >
              <View>
                <Text style={[styles.langNative, active && styles.langNativeActive]}>
                  {LANG_NATIVE[lang]}
                </Text>
                <Text style={[styles.langEng, active && styles.langEngActive]}>{lang}</Text>
              </View>
              {active ? <CheckCircle2 size={16} color={COLORS.accentIndigoGlow} /> : null}
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Login & Voice-Quiz KYC Glass Card */}
      <View style={styles.card}>
        <Text style={styles.label}>Mobile Number (India +91)</Text>
        <View style={styles.phoneInputWrap}>
          <View style={styles.prefixPill}>
            <Text style={styles.prefixText}>🇮🇳 +91</Text>
          </View>
          <TextInput
            style={styles.input}
            placeholder="98765 43210"
            placeholderTextColor={COLORS.textSecondary}
            keyboardType="phone-pad"
            maxLength={12}
            value={phone}
            onChangeText={setPhone}
          />
        </View>

        {/* Quick Voice-Quiz KYC */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => setVoiceVerified((v) => !v)}
          style={styles.voiceQuizCard}
        >
          <View style={styles.voiceLeft}>
            <View style={styles.micCircle}>
              <Mic size={16} color={COLORS.accentIndigoGlow} />
            </View>
            <View>
              <Text style={styles.voiceTitle}>Quick Voice-Quiz KYC</Text>
              <Text style={styles.voiceSub}>Tap to toggle 3s AI Real-Voice check</Text>
            </View>
          </View>
          <View style={[styles.verifiedBadge, !voiceVerified && styles.pendingBadge]}>
            <ShieldCheck
              size={12}
              color={voiceVerified ? COLORS.emerald : COLORS.gold}
            />
            <Text
              style={[
                styles.verifiedText,
                { color: voiceVerified ? COLORS.emerald : COLORS.gold },
              ]}
            >
              {voiceVerified ? 'Verified Real Voice' : 'Verify 3s'}
            </Text>
          </View>
        </TouchableOpacity>

        {/* Glowing Continue CTA */}
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => {
            if (phone.trim().length < 6) {
              Alert.alert('Demo Mode', 'Entering VibeCast with quick demo OTP!');
            }
            handleLogin('OTP');
          }}
        >
          <LinearGradient
            colors={[COLORS.accentIndigo, COLORS.accentMagenta]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.primaryBtn}
          >
            <Phone size={16} color="#FFFFFF" />
            <Text style={styles.primaryText}>Continue with Phone OTP</Text>
          </LinearGradient>
        </TouchableOpacity>

        {/* Social Auth Pills */}
        <View style={styles.socialRow}>
          <TouchableOpacity
            style={styles.socialBtn}
            onPress={() => handleLogin('Google')}
          >
            <Text style={styles.socialText}>G  Google</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.socialBtn}
            onPress={() => handleLogin('Apple')}
          >
            <Text style={styles.socialText}>  Apple ID</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.consentText}>
          By continuing, you confirm you are 18+ and agree to VibeCast DPDP Privacy &amp; Audio Safety Policy.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary },
  content: { paddingTop: 56, paddingBottom: 36, paddingHorizontal: SPACING.lg },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: SPACING.xl },
  logoBadge: {
    width: 50,
    height: 50,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brand: { color: COLORS.textPrimary, fontSize: 26, fontWeight: '800', letterSpacing: -0.4 },
  liveChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  liveChipText: { color: COLORS.gold, fontSize: 10, fontWeight: '800' },
  sub: { color: COLORS.textSecondary, fontSize: 12, marginTop: 3 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionLabel: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '700' },
  sectionHint: { color: COLORS.accentIndigoGlow, fontSize: 11, fontWeight: '700' },
  langGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: SPACING.lg,
  },
  langCard: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  langCardActive: {
    borderColor: COLORS.accentIndigoGlow,
    backgroundColor: 'rgba(99, 102, 241, 0.14)',
  },
  langNative: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '700' },
  langNativeActive: { color: '#FFFFFF' },
  langEng: { color: COLORS.textSecondary, fontSize: 11, marginTop: 1 },
  langEngActive: { color: COLORS.goldSoft },
  card: {
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: SPACING.lg,
  },
  label: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600', marginBottom: 8 },
  phoneInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingHorizontal: 10,
    marginBottom: 12,
  },
  prefixPill: {
    paddingRight: 10,
    borderRightWidth: 1,
    borderRightColor: COLORS.borderSubtle,
    marginRight: 10,
  },
  prefixText: { color: COLORS.textPrimary, fontSize: 13, fontWeight: '700' },
  input: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '600',
    paddingVertical: 12,
  },
  voiceQuizCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(11, 15, 25, 0.7)',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.35)',
    padding: 10,
    marginBottom: 14,
  },
  voiceLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  micCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(99, 102, 241, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceTitle: { color: COLORS.textPrimary, fontSize: 12, fontWeight: '700' },
  voiceSub: { color: COLORS.textSecondary, fontSize: 10, marginTop: 1 },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.4)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  pendingBadge: {
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderColor: 'rgba(245, 158, 11, 0.4)',
  },
  verifiedText: { fontSize: 10, fontWeight: '700' },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
  },
  primaryText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  socialRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  socialBtn: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    borderRadius: RADIUS.sm,
    paddingVertical: 11,
    alignItems: 'center',
  },
  socialText: { color: COLORS.textPrimary, fontSize: 13, fontWeight: '700' },
  consentText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    textAlign: 'center',
    marginTop: 12,
    lineHeight: 14,
  },
});
