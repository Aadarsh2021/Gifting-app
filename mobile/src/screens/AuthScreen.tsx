import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { LinearGradient } from '../components/LinearGradient';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  AudioWaveform,
  Zap,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Dice5,
  BadgeCheck,
  Mic,
  ShieldCheck,
  ScanFace,
  Sparkles,
  Smartphone,
  UserCircle2,
} from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';
import { RootStackParamList } from '../navigation/RootNavigator';

const VIBE_TAGS = ['Music', 'Chill', 'PK Host', 'Gaming'] as const;

export default function AuthScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { setUser, setActiveLanguage } = useAppStore();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [phone, setPhone] = useState('98204 77190');
  const [otp, setOtp] = useState('7492');
  const [selectedId, setSelectedId] = useState<'7777' | '8808'>('7777');
  const [selectedTags, setSelectedTags] = useState<string[]>(['Music', 'PK Host']);
  const [voiceVerified, setVoiceVerified] = useState(true);
  const [faceScanned, setFaceScanned] = useState(false);
  const [pin, setPin] = useState('194700');

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const completeAuth = (method: 'OTP' | 'Google' | 'Apple' | 'Listener') => {
    const numericId = Number(selectedId) || 7777;
    setActiveLanguage('Hindi');
    setUser({
      id: `user-${numericId}`,
      uid: numericId,
      name: phone.trim() ? `Aarav_${phone.replace(/\s+/g, '').slice(-4)}` : `${method}_Host`,
      language: 'Hindi',
      coins: 14850,
      points: 60625,
      wealthLevel: 18,
      charmLevel: 14,
      vipDaysLeft: 3,
      isVanityId: true,
    });
    navigation.replace('MainTabs');
  };

  if (step === 2) {
    const otpDigits = Array.from({ length: 6 }, (_, i) => otp[i] ?? '•');
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.stepContent}>
        <View>
          <View style={styles.stepHeaderRow}>
            <TouchableOpacity style={styles.backBtn} onPress={() => setStep(1)}>
              <ArrowLeft size={18} color={COLORS.textPrimary} />
            </TouchableOpacity>
            <Text style={styles.stepIndicator}>STEP 2 / 3</Text>
          </View>
          <Text style={styles.stepTitle}>Enter 6-Digit OTP</Text>
          <Text style={styles.stepSub}>
            Sent via SMS to <Text style={styles.monoHighlight}>+91 {phone || '98204 77190'}</Text>
          </Text>
        </View>

        <View style={styles.stepMain}>
          <View style={styles.otpRow}>
            {otpDigits.map((d, idx) => {
              const filled = idx < otp.length;
              return (
                <View key={idx} style={[styles.otpBox, filled && styles.otpBoxActive]}>
                  <Text style={[styles.otpDigit, !filled && styles.otpPlaceholder]}>{d}</Text>
                </View>
              );
            })}
          </View>

          <TextInput
            value={otp}
            onChangeText={(v) => setOtp(v.replace(/\D/g, '').slice(0, 6))}
            keyboardType="number-pad"
            maxLength={6}
            placeholder="Tap to edit 6-digit OTP"
            placeholderTextColor={COLORS.textSecondary}
            style={styles.hiddenOtpHelper}
          />

          <View style={styles.otpMetaRow}>
            <Text style={styles.autoFillText}>Auto-filling from Messages...</Text>
            <Text style={styles.resendText}>Resend in 00:30</Text>
          </View>

          {/* Your VibeCast Pass */}
          <View style={styles.passCard}>
            <View style={styles.passTop}>
              <View style={styles.rowGap}>
                <BadgeCheck size={18} color={COLORS.gold} />
                <Text style={styles.passTitle}>Your VibeCast Pass</Text>
              </View>
              <View style={styles.vipBadge}>
                <Text style={styles.vipBadgeText}>3-DAY VIP</Text>
              </View>
            </View>

            <View style={styles.idGrid}>
              <TouchableOpacity
                style={[styles.idOption, selectedId === '7777' && styles.idOptionActive]}
                onPress={() => setSelectedId('7777')}
              >
                <Text style={[styles.idText, selectedId === '7777' && { color: COLORS.gold }]}>
                  ID: 7777
                </Text>
                <CheckCircle2
                  size={16}
                  color={selectedId === '7777' ? COLORS.gold : COLORS.textSecondary}
                />
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.idOption, selectedId === '8808' && styles.idOptionActive]}
                onPress={() => setSelectedId('8808')}
              >
                <Text style={[styles.idText, selectedId === '8808' && { color: COLORS.gold }]}>
                  ID: 8808
                </Text>
                <Dice5
                  size={16}
                  color={selectedId === '8808' ? COLORS.gold : COLORS.textSecondary}
                />
              </TouchableOpacity>
            </View>

            <Text style={styles.tagLabel}>Select Vibe Tags</Text>
            <View style={styles.tagsWrap}>
              {VIBE_TAGS.map((tag) => {
                const active = selectedTags.includes(tag);
                return (
                  <TouchableOpacity
                    key={tag}
                    onPress={() => toggleTag(tag)}
                    style={[
                      styles.tagPill,
                      active &&
                        (tag === 'PK Host' ? styles.tagPillMagenta : styles.tagPillIndigo),
                    ]}
                  >
                    <Text style={[styles.tagText, active && { color: '#FFFFFF' }]}>{tag}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>

        <TouchableOpacity activeOpacity={0.9} onPress={() => setStep(3)}>
          <LinearGradient
            colors={[COLORS.accentIndigo, COLORS.accentMagenta]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.ctaBtn}
          >
            <Text style={styles.ctaText}>Enter VibeCast</Text>
            <ArrowRight size={18} color="#FFFFFF" />
          </LinearGradient>
        </TouchableOpacity>
      </ScrollView>
    );
  }

  if (step === 3) {
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.stepContent}>
        <View>
          <View style={styles.stepHeaderRow}>
            <TouchableOpacity style={styles.backBtn} onPress={() => setStep(2)}>
              <ArrowLeft size={18} color={COLORS.textPrimary} />
            </TouchableOpacity>
            <Text style={styles.stepIndicator}>STEP 3 / 3</Text>
          </View>
          <Text style={styles.stepTitle}>Voice-Print &amp; Payout Shield</Text>
        </View>

        <View style={styles.stepMain}>
          {/* Voice-Print Scanner */}
          <View style={styles.voiceCard}>
            <View style={[styles.verifiedChip, !voiceVerified && styles.pendingChip]}>
              <ShieldCheck
                size={14}
                color={voiceVerified ? COLORS.bgPrimary : COLORS.gold}
              />
              <Text
                style={[
                  styles.verifiedChipText,
                  !voiceVerified && { color: COLORS.gold },
                ]}
              >
                {voiceVerified ? 'Real Voice Verified' : 'Tap Mic for 3s Check'}
              </Text>
            </View>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => setVoiceVerified((v) => !v)}
              style={styles.outerRing}
            >
              <View style={styles.middleRing}>
                <LinearGradient
                  colors={[COLORS.accentIndigo, COLORS.accentMagenta]}
                  style={styles.micOrb}
                >
                  <Mic size={28} color="#FFFFFF" />
                </LinearGradient>
              </View>
            </TouchableOpacity>

            <Text style={styles.voicePromptTitle}>
              Speak for 3s to unlock Mic &amp; 75% Host Split
            </Text>
            <Text style={styles.voiceScript}>&quot;Hey VibeCast, ready to go live!&quot;</Text>
          </View>

          {/* Payout Shield */}
          <View style={styles.shieldCard}>
            <View style={styles.shieldHeader}>
              <View style={styles.rowGap}>
                <ShieldCheck size={18} color={COLORS.gold} />
                <View>
                  <Text style={styles.shieldTitle}>Payout Shield</Text>
                  <Text style={styles.shieldSub}>Instant UPI &amp; Global Payouts</Text>
                </View>
              </View>
              <View style={styles.optionalBadge}>
                <Text style={styles.optionalText}>HOST OPTIONAL</Text>
              </View>
            </View>

            <View style={styles.livenessRow}>
              <View style={styles.faceCircle}>
                <ScanFace size={22} color={COLORS.emerald} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.livenessTitle}>Face Liveness Mini-Check</Text>
                <Text style={styles.livenessSub}>
                  {faceScanned ? 'Liveness Verified ✓' : 'Ready • 1-Tap Scan'}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.scanBtn}
                onPress={() => setFaceScanned((v) => !v)}
              >
                <Text style={styles.scanBtnText}>{faceScanned ? 'Done' : 'Scan'}</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.pinLabel}>6-Digit Withdrawal PIN</Text>
            <View style={styles.pinRow}>
              {Array.from({ length: 6 }, (_, i) => (
                <View
                  key={i}
                  style={[styles.pinBox, i < 3 && styles.pinBoxActive]}
                >
                  <Text style={styles.pinDigit}>{i < 3 ? '•' : pin[i] ?? '0'}</Text>
                </View>
              ))}
            </View>
            <TextInput
              value={pin}
              onChangeText={(v) => setPin(v.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              maxLength={6}
              placeholder="Tap to customize 6-digit PIN"
              placeholderTextColor={COLORS.textSecondary}
              style={styles.hiddenOtpHelper}
            />
          </View>
        </View>

        <View style={{ gap: 10 }}>
          <TouchableOpacity activeOpacity={0.9} onPress={() => completeAuth('OTP')}>
            <LinearGradient
              colors={[COLORS.accentIndigo, COLORS.accentMagenta]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.ctaBtn}
            >
              <ShieldCheck size={18} color="#FFFFFF" />
              <Text style={styles.ctaText}>Unlock Mic &amp; Payouts</Text>
            </LinearGradient>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.skipRow}
            onPress={() => completeAuth('Listener')}
          >
            <Text style={styles.skipText}>Skip &amp; Listen Only →</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.stepContent}
      showsVerticalScrollIndicator={false}
    >
      {/* Top 3D Audio Orb + VibeCast Wordmark */}
      <View style={styles.heroHeader}>
        <View style={styles.orbOuter}>
          <LinearGradient
            colors={[COLORS.accentIndigoGlow, COLORS.accentMagenta]}
            style={styles.orbInner}
          >
            <AudioWaveform size={32} color="#FFFFFF" />
          </LinearGradient>
          <View style={styles.liveBadge}>
            <Text style={styles.liveBadgeText}>LIVE AUDIO</Text>
          </View>
        </View>
        <Text style={styles.brand}>VibeCast</Text>
        <Text style={styles.tagline}>Live Voices. Real Rewards.</Text>
      </View>

      {/* Center Glass Card */}
      <View style={styles.glassCard}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>Instant Sign-In</Text>
          <Text style={styles.stepIndicator}>STEP 1 / 3</Text>
        </View>

        <View style={styles.phoneBox}>
          <View style={styles.prefixRow}>
            <Text style={styles.prefixCode}>+91</Text>
            <Text style={styles.prefixGlobal}>/ Global</Text>
          </View>
          <TextInput
            style={styles.phoneInput}
            value={phone}
            onChangeText={setPhone}
            placeholder="98204 77190"
            placeholderTextColor={COLORS.textSecondary}
            keyboardType="phone-pad"
            maxLength={14}
          />
        </View>

        <TouchableOpacity activeOpacity={0.9} onPress={() => setStep(2)}>
          <LinearGradient
            colors={[COLORS.accentIndigo, COLORS.accentMagenta]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.ctaBtn}
          >
            <Text style={styles.ctaText}>Get Instant OTP</Text>
            <Zap size={17} color="#FFFFFF" />
          </LinearGradient>
        </TouchableOpacity>

        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>OR CONTINUE WITH</Text>
          <View style={styles.dividerLine} />
        </View>

        <TouchableOpacity
          style={styles.socialBtn}
          onPress={() => completeAuth('Google')}
        >
          <UserCircle2 size={18} color={COLORS.textPrimary} />
          <Text style={styles.socialText}>Continue with Google</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.socialBtn}
          onPress={() => completeAuth('Apple')}
        >
          <Smartphone size={18} color={COLORS.textPrimary} />
          <Text style={styles.socialText}>Continue with Apple</Text>
        </TouchableOpacity>

        <View style={styles.hookPill}>
          <Sparkles size={13} color={COLORS.gold} />
          <Text style={styles.hookText}>
            Claim Free 3-Day VIP Entry + Lucky ID Preview
          </Text>
        </View>
      </View>

      <Text style={styles.consentText}>
        By continuing, you confirm you are <Text style={{ color: COLORS.textPrimary, fontWeight: '700' }}>18+</Text> and accept our{' '}
        <Text style={{ color: COLORS.accentIndigoGlow }}>Privacy Policy &amp; Terms</Text>.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary },
  stepContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingTop: 52,
    paddingBottom: 28,
    paddingHorizontal: SPACING.lg,
    gap: 18,
  },
  heroHeader: { alignItems: 'center', paddingTop: 10 },
  orbOuter: {
    width: 94,
    height: 94,
    borderRadius: 47,
    backgroundColor: 'rgba(99, 102, 241, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  orbInner: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  liveBadge: {
    position: 'absolute',
    bottom: -6,
    backgroundColor: COLORS.gold,
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  liveBadgeText: { color: '#2A1700', fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  brand: { color: COLORS.textPrimary, fontSize: 28, fontWeight: '800', letterSpacing: -0.4 },
  tagline: { color: COLORS.accentIndigoGlow, fontSize: 14, marginTop: 4, fontWeight: '500' },
  glassCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: SPACING.lg,
    gap: 12,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { color: COLORS.textPrimary, fontSize: 15, fontWeight: '700' },
  stepIndicator: { color: COLORS.accentIndigoGlow, fontSize: 11, fontWeight: '700' },
  phoneBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 10,
  },
  prefixRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingRight: 10,
    borderRightWidth: 1,
    borderRightColor: 'rgba(255,255,255,0.15)',
  },
  prefixCode: { color: COLORS.gold, fontSize: 14, fontWeight: '800' },
  prefixGlobal: { color: COLORS.textSecondary, fontSize: 11 },
  phoneInput: { flex: 1, color: COLORS.textPrimary, fontSize: 15, fontWeight: '700', padding: 0 },
  ctaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: RADIUS.full,
  },
  ctaText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 2 },
  dividerLine: { flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.1)' },
  dividerText: { color: COLORS.textSecondary, fontSize: 10, fontWeight: '700' },
  socialBtn: {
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
  socialText: { color: COLORS.textPrimary, fontSize: 13, fontWeight: '600' },
  hookPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.4)',
    borderRadius: RADIUS.full,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  hookText: { color: COLORS.goldSoft, fontSize: 11, fontWeight: '600' },
  consentText: { color: COLORS.textSecondary, fontSize: 12, textAlign: 'center', lineHeight: 18 },
  stepHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepTitle: { color: COLORS.textPrimary, fontSize: 22, fontWeight: '700' },
  stepSub: { color: COLORS.textSecondary, fontSize: 13, marginTop: 4 },
  monoHighlight: { color: COLORS.textPrimary, fontWeight: '700' },
  stepMain: { gap: 14 },
  otpRow: { flexDirection: 'row', gap: 8 },
  otpBox: {
    flex: 1,
    height: 54,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpBoxActive: { borderWidth: 2, borderColor: COLORS.accentIndigoGlow },
  otpDigit: { color: COLORS.textPrimary, fontSize: 20, fontWeight: '700' },
  otpPlaceholder: { color: COLORS.textSecondary },
  hiddenOtpHelper: {
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    color: COLORS.textPrimary,
    fontSize: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  otpMetaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  autoFillText: { color: COLORS.emerald, fontSize: 12, fontWeight: '600' },
  resendText: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '600' },
  passCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.45)',
    padding: SPACING.lg,
    gap: 12,
  },
  passTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  passTitle: { color: COLORS.textPrimary, fontSize: 15, fontWeight: '700' },
  vipBadge: { backgroundColor: COLORS.gold, paddingHorizontal: 10, paddingVertical: 3, borderRadius: RADIUS.full },
  vipBadgeText: { color: '#2A1700', fontSize: 10, fontWeight: '800' },
  idGrid: { flexDirection: 'row', gap: 8 },
  idOption: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  idOptionActive: { borderWidth: 2, borderColor: COLORS.gold },
  idText: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '700' },
  tagLabel: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '600' },
  tagsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tagPill: {
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    borderRadius: RADIUS.full,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  tagPillIndigo: { backgroundColor: COLORS.accentIndigo, borderColor: COLORS.accentIndigo },
  tagPillMagenta: { backgroundColor: COLORS.accentMagentaDeep, borderColor: COLORS.accentMagentaDeep },
  tagText: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '700' },
  voiceCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: SPACING.lg,
    alignItems: 'center',
    gap: 12,
  },
  verifiedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.emerald,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  pendingChip: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderWidth: 1,
    borderColor: COLORS.gold,
  },
  verifiedChipText: { color: COLORS.bgPrimary, fontSize: 11, fontWeight: '800' },
  outerRing: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.4)',
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  middleRing: {
    width: 92,
    height: 92,
    borderRadius: 46,
    borderWidth: 2,
    borderColor: 'rgba(236, 72, 153, 0.6)',
    backgroundColor: 'rgba(99, 102, 241, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  micOrb: {
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  voicePromptTitle: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  voiceScript: { color: COLORS.accentIndigoGlow, fontSize: 12, fontWeight: '600' },
  shieldCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: SPACING.md,
    gap: 12,
  },
  shieldHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  shieldTitle: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '700' },
  shieldSub: { color: COLORS.textSecondary, fontSize: 11 },
  optionalBadge: {
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    borderRadius: RADIUS.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  optionalText: { color: COLORS.accentIndigoGlow, fontSize: 10, fontWeight: '700' },
  livenessRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 10,
  },
  faceCircle: {
    width: 44,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: COLORS.emerald,
    backgroundColor: COLORS.bgCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  livenessTitle: { color: COLORS.textPrimary, fontSize: 12, fontWeight: '700' },
  livenessSub: { color: COLORS.emerald, fontSize: 11, marginTop: 2 },
  scanBtn: {
    backgroundColor: COLORS.emerald,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  scanBtnText: { color: COLORS.bgPrimary, fontSize: 11, fontWeight: '800' },
  pinLabel: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '600' },
  pinRow: { flexDirection: 'row', gap: 6 },
  pinBox: {
    flex: 1,
    height: 42,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinBoxActive: { borderColor: COLORS.accentIndigoGlow },
  pinDigit: { color: COLORS.textPrimary, fontSize: 15, fontWeight: '700' },
  skipRow: { alignItems: 'flex-end', paddingTop: 2 },
  skipText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
});
