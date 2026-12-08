import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Phone, Sparkles, Globe } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { INDIAN_LANGUAGES } from '../data/catalog';
import { AppLanguage } from '../types';
import { useAppStore } from '../store/useAppStore';
import { RootStackParamList } from '../navigation/RootNavigator';

export default function AuthScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { setUser, setActiveLanguage } = useAppStore();
  const [phone, setPhone] = useState('');
  const [selectedLang, setSelectedLang] = useState<AppLanguage>('Hindi');

  const handleLogin = (method: 'OTP' | 'Google') => {
    const uid = Math.floor(100000 + Math.random() * 899999);
    setActiveLanguage(selectedLang);
    setUser({
      id: `user-${uid}`,
      uid,
      name: phone ? `User_${phone.slice(-4)}` : `${method}_Host`,
      language: selectedLang,
      coins: 5000,
      points: 12500,
      wealthLevel: 1,
      charmLevel: 1,
      vipDaysLeft: 30,
      isVanityId: false,
    });
    navigation.replace('MainTabs');
  };

  return (
    <View style={styles.container}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Sparkles size={26} color={COLORS.gold} />
        <Text style={styles.brand}>Lush Voice Party</Text>
      </View>
      <Text style={styles.sub}>15–30 Seat Voice Rooms • 75% Host Split • Instant UPI</Text>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
        <Globe size={14} color={COLORS.accentIndigo} />
        <Text style={[styles.sectionLabel, { marginBottom: 0 }]}>Select Your Language</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.langRow}>
        {INDIAN_LANGUAGES.map((lang) => {
          const active = selectedLang === lang;
          return (
            <TouchableOpacity
              key={lang}
              onPress={() => setSelectedLang(lang)}
              style={[styles.langPill, active && styles.langPillActive]}
            >
              <Text style={[styles.langText, active && styles.langTextActive]}>{lang}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <View style={styles.card}>
        <Text style={styles.label}>Phone Number (India +91)</Text>
        <TextInput
          style={styles.input}
          placeholder="+91 98765 43210"
          placeholderTextColor={COLORS.textSecondary}
          keyboardType="phone-pad"
          value={phone}
          onChangeText={setPhone}
        />
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => {
            if (phone.trim().length < 6) {
              Alert.alert('Demo Mode', 'Entering with quick demo OTP!');
            }
            handleLogin('OTP');
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Phone size={15} color={COLORS.textPrimary} />
            <Text style={styles.primaryText}>Continue with Phone OTP</Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity style={styles.googleBtn} onPress={() => handleLogin('Google')}>
          <Text style={styles.googleText}>Continue with Google</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary, paddingHorizontal: SPACING.xl, justifyContent: 'center' },
  brand: { color: COLORS.textPrimary, fontSize: 28, fontWeight: '800' },
  sub: { color: COLORS.textSecondary, fontSize: 13, marginTop: 6, marginBottom: SPACING.xl },
  sectionLabel: { color: COLORS.textPrimary, fontSize: 13, fontWeight: '700', marginBottom: 8 },
  langRow: { maxHeight: 42, marginBottom: SPACING.lg },
  langPill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: RADIUS.full, backgroundColor: COLORS.bgCard, marginRight: 8, borderWidth: 1, borderColor: COLORS.borderSubtle },
  langPillActive: { backgroundColor: COLORS.accentIndigo, borderColor: COLORS.accentIndigo },
  langText: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '600' },
  langTextActive: { color: COLORS.textPrimary },
  card: { backgroundColor: COLORS.bgCard, padding: SPACING.lg, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.borderSubtle, gap: 12 },
  label: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  input: { backgroundColor: COLORS.bgPrimary, color: COLORS.textPrimary, paddingHorizontal: 14, paddingVertical: 12, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.borderSubtle },
  primaryBtn: { backgroundColor: COLORS.accentIndigo, paddingVertical: 14, borderRadius: RADIUS.sm, alignItems: 'center' },
  primaryText: { color: COLORS.textPrimary, fontWeight: '700', fontSize: 14 },
  googleBtn: { backgroundColor: COLORS.bgPrimary, paddingVertical: 13, borderRadius: RADIUS.sm, alignItems: 'center', borderWidth: 1, borderColor: COLORS.borderSubtle },
  googleText: { color: COLORS.textPrimary, fontWeight: '600', fontSize: 14 },
});
