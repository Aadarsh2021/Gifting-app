import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Radio } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { RootStackParamList } from '../navigation/RootNavigator';
import { useAppStore } from '../store/useAppStore';
import { AppLanguage } from '../types';

export default function GoLiveScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { user, createRoom } = useAppStore();
  const [title, setTitle] = useState('My Voice Party Room');

  const launchRoom = async () => {
    const roomId = `room-${Math.floor(1000 + Math.random() * 9000)}-${Date.now().toString(36).slice(-4)}`;
    const roomTitle = title.trim() || 'Voice Party Room';
    const hostName = user?.name || 'Host';
    await createRoom({
      id: roomId,
      title: roomTitle,
      lang: (user?.language as AppLanguage) || 'Hindi',
      host: hostName,
      listeners: 1,
      category: 'Party',
      maxSeats: 12,
      seatCount: 12,
      hostAvatar: user?.avatar,
    });
    navigation.navigate('VoiceRoom', { roomId, title: roomTitle, hostName, category: 'Party' });
  };

  return (
    <View style={styles.container}>
      <Radio size={36} color={COLORS.accentMagenta} />
      <Text style={styles.header}>Start a Voice Party</Text>
      <Text style={styles.sub}>15–30 Mic Seats • AI Noise Cancellation • Instant PK Ready</Text>

      <View style={styles.card}>
        <Text style={styles.label}>Room Title</Text>
        <TextInput
          style={styles.input}
          value={title}
          onChangeText={setTitle}
          placeholder="Enter room title..."
          placeholderTextColor={COLORS.textSecondary}
        />
        <TouchableOpacity style={styles.goBtn} onPress={launchRoom}>
          <Text style={styles.goText}>Go Live Now</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary, paddingHorizontal: SPACING.xl, justifyContent: 'center', alignItems: 'center', gap: 10 },
  header: { color: COLORS.textPrimary, fontSize: 22, fontWeight: '800' },
  sub: { color: COLORS.textSecondary, fontSize: 12.5, textAlign: 'center', marginBottom: 12 },
  card: { width: '100%', backgroundColor: COLORS.bgCard, padding: SPACING.lg, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.borderSubtle, gap: 12 },
  label: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  input: { backgroundColor: COLORS.bgPrimary, color: COLORS.textPrimary, paddingHorizontal: 14, paddingVertical: 12, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.borderSubtle },
  goBtn: { backgroundColor: COLORS.accentMagenta, paddingVertical: 14, borderRadius: RADIUS.sm, alignItems: 'center' },
  goText: { color: COLORS.textPrimary, fontWeight: '800', fontSize: 15 },
});
