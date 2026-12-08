import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Heart, Radio } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { RootStackParamList } from '../navigation/RootNavigator';

const INITIAL_POSTS = [
  { id: 'm1', author: 'Simran', lang: 'Punjabi', text: 'Starting Ludo + Greedy party tonight at 9 PM!', likes: 42, roomId: 'room-102', roomTitle: 'Ludo + Greedy Party' },
  { id: 'm2', author: 'Kabir', lang: 'Hindi', text: '1v1 PK Battle challenge open — come join my room!', likes: 89, roomId: 'room-103', roomTitle: 'PK Battle Arena (1v1)' },
  { id: 'm3', author: 'Riya', lang: 'Telugu', text: 'Chill chai & poetry session live now.', likes: 31, roomId: 'room-104', roomTitle: 'Chill Chai & Poetry' },
];

export default function MomentsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [likedIds, setLikedIds] = useState<string[]>([]);

  const toggleLike = (id: string) => {
    setLikedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.header}>Moments Feed</Text>
      {INITIAL_POSTS.map((post) => {
        const liked = likedIds.includes(post.id);
        return (
          <View key={post.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.author}>{post.author} • {post.lang}</Text>
              <TouchableOpacity
                style={styles.joinPill}
                onPress={() => navigation.navigate('VoiceRoom', { roomId: post.roomId, title: post.roomTitle })}
              >
                <Radio size={12} color={COLORS.textPrimary} />
                <Text style={styles.joinText}>Join Room</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.body}>{post.text}</Text>
            <TouchableOpacity style={styles.likeBtn} onPress={() => toggleLike(post.id)}>
              <Heart size={15} color={liked ? COLORS.accentMagenta : COLORS.textSecondary} />
              <Text style={styles.likeText}>{post.likes + (liked ? 1 : 0)} Likes</Text>
            </TouchableOpacity>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary },
  content: { paddingTop: 52, paddingHorizontal: SPACING.lg, paddingBottom: 24, gap: 12 },
  header: { color: COLORS.textPrimary, fontSize: 22, fontWeight: '700', marginBottom: 4 },
  card: { backgroundColor: COLORS.bgCard, padding: SPACING.lg, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.borderSubtle, gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  author: { color: COLORS.accentIndigo, fontSize: 13.5, fontWeight: '700' },
  joinPill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: COLORS.accentMagenta, paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.full },
  joinText: { color: COLORS.textPrimary, fontSize: 11, fontWeight: '700' },
  body: { color: COLORS.textPrimary, fontSize: 14, lineHeight: 20 },
  likeBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  likeText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
});
