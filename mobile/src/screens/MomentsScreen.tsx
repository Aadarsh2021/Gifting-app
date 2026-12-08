import React from "react";
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from "react-native";
import { Heart, Mic } from "lucide-react-native";
import { COLORS, RADIUS, SPACING } from "../theme/tokens";

interface MomentPost {
  id: string;
  user: string;
  text: string;
  likes: number;
  isVoice: boolean;
}

const POSTS: MomentPost[] = [
  { id: "m1", user: "Aarav", text: "Late night karaoke with the crew!", likes: 42, isVoice: true },
  { id: "m2", user: "Simran", text: "Chai at the lounge was perfect.", likes: 18, isVoice: false },
  { id: "m3", user: "Kabir", text: "PK battle was insane and we all lost together.", likes: 57, isVoice: true },
  { id: "m4", user: "Riya", text: "Poetry reading under the stars.", likes: 25, isVoice: false },
  { id: "m5", user: "Omkar", text: "Comedy adda had everyone in tears.", likes: 33, isVoice: true },
];

export default function MomentsScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.header}>Moments</Text>
      <ScrollView showsVerticalScrollIndicator={false} style={styles.list}>
        {POSTS.map((p) => (
          <View key={p.id} style={styles.card}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{p.user.charAt(0)}</Text>
            </View>
            <View style={styles.cardBody}>
              <View style={styles.userRow}>
                <Text style={styles.userName}>{p.user}</Text>
                {p.isVoice ? (
                  <View style={styles.voiceTag}>
                    <Mic size={12} color={COLORS.accentIndigo} />
                  </View>
                ) : null}
              </View>
              <Text style={styles.cardText}>{p.text}</Text>
              <View style={styles.likeRow}>
                <Heart size={14} color={COLORS.accentMagenta} />
                <Text style={styles.likeText}>{p.likes}</Text>
              </View>
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary, paddingTop: 52, paddingHorizontal: SPACING.lg },
  header: { color: COLORS.textPrimary, fontSize: 22, fontWeight: "700", marginBottom: SPACING.md },
  list: { flex: 1 },
  card: { flexDirection: "row", gap: SPACING.md, backgroundColor: COLORS.bgCard, padding: SPACING.lg, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.borderSubtle, marginBottom: SPACING.md },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(99,102,241,0.2)", alignItems: "center", justifyContent: "center" },
  avatarText: { color: COLORS.accentIndigo, fontWeight: "800", fontSize: 18 },
  cardBody: { flex: 1 },
  userRow: { flexDirection: "row", alignItems: "center", gap: SPACING.md },
  userName: { color: COLORS.textPrimary, fontSize: 15, fontWeight: "700" },
  voiceTag: { width: 24, height: 24, borderRadius: RADIUS.sm, backgroundColor: "rgba(16,185,129,0.15)", alignItems: "center", justifyContent: "center" },
  cardText: { color: COLORS.textSecondary, fontSize: 13, marginTop: 4 },
  likeRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6 },
  likeText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: "600" },
});
