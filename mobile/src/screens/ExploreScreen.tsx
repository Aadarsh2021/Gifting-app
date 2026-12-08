import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Zap, Users, Radio } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';
import { INDIAN_LANGUAGES, SAMPLE_ROOMS } from '../data/catalog';
import { Room } from '../types';
import { RootStackParamList } from '../navigation/RootNavigator';

const FILTER_LANGS = ['All', ...INDIAN_LANGUAGES];

export default function ExploreScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { activeLanguage, setActiveLanguage } = useAppStore();

  const filtered: Room[] =
    activeLanguage === 'All'
      ? SAMPLE_ROOMS
      : SAMPLE_ROOMS.filter((r) => r.lang === activeLanguage);

  const quickMatch = () => {
    const target = filtered[0] ?? SAMPLE_ROOMS[0];
    navigation.navigate('VoiceRoom', { roomId: target.id, title: target.title });
  };

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Radio size={20} color={COLORS.accentIndigo} />
          <Text style={styles.header}>Explore Party</Text>
        </View>
        <TouchableOpacity style={[styles.quickBtn, { flexDirection: 'row', alignItems: 'center', gap: 5 }]} onPress={quickMatch}>
          <Zap size={13} color={COLORS.textPrimary} />
          <Text style={styles.quickText}>1-Tap Quick Match</Text>
        </TouchableOpacity>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.langBar}>
        {FILTER_LANGS.map((lang) => {
          const active = activeLanguage === lang;
          return (
            <TouchableOpacity
              key={lang}
              onPress={() => setActiveLanguage(lang)}
              style={[styles.pill, active && styles.pillActive]}
            >
              <Text style={[styles.pillText, active && styles.pillTextActive]}>{lang}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <View style={styles.listWrap}>
        <FlashList
          data={filtered}
          keyExtractor={(item) => item.id}
          estimatedItemSize={108}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.card}
              onPress={() => navigation.navigate('VoiceRoom', { roomId: item.id, title: item.title })}
            >
              <View style={[styles.badge, { flexDirection: 'row', alignItems: 'center', gap: 5 }]}>
                <Users size={11} color={COLORS.accentIndigo} />
                <Text style={styles.badgeText}>
                  {item.lang} • {item.category} • {item.listeners} live
                </Text>
              </View>
              <Text style={styles.cardTitle}>{item.title}</Text>
              <Text style={styles.cardHost}>Host: {item.host}</Text>
            </TouchableOpacity>
          )}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary, paddingTop: 52, paddingHorizontal: SPACING.lg },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.md },
  header: { color: COLORS.textPrimary, fontSize: 22, fontWeight: '700' },
  quickBtn: { backgroundColor: COLORS.accentMagenta, paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.full },
  quickText: { color: COLORS.textPrimary, fontSize: 12, fontWeight: '700' },
  langBar: { maxHeight: 42, marginBottom: SPACING.md },
  pill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: RADIUS.full, backgroundColor: COLORS.bgCard, marginRight: 8, borderWidth: 1, borderColor: COLORS.borderSubtle },
  pillActive: { backgroundColor: COLORS.accentIndigo, borderColor: COLORS.accentIndigo },
  pillText: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '600' },
  pillTextActive: { color: COLORS.textPrimary },
  listWrap: { flex: 1 },
  card: { backgroundColor: COLORS.bgCard, padding: SPACING.lg, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.borderSubtle, marginBottom: 12 },
  badge: { alignSelf: 'flex-start', backgroundColor: 'rgba(99, 102, 241, 0.18)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.full, marginBottom: 8 },
  badgeText: { color: COLORS.accentIndigo, fontSize: 11, fontWeight: '700' },
  cardTitle: { color: COLORS.textPrimary, fontSize: 16, fontWeight: '700' },
  cardHost: { color: COLORS.textSecondary, fontSize: 13, marginTop: 4 },
});
