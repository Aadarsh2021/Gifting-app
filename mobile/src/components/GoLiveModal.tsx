import React, { useState } from "react";
import { Modal, View, Text, TextInput, TouchableOpacity, StyleSheet } from "react-native";
import { COLORS, RADIUS, SPACING } from "../theme/tokens";

interface Props {
  visible: boolean;
  onClose: () => void;
  onCreate: (roomId: string, title: string) => void;
}

export default function GoLiveModal({ visible, onClose, onCreate }: Props) {
  const [title, setTitle] = useState("New Voice Party");

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>Create a Room</Text>
          <Text style={styles.label}>Room title</Text>
          <TextInput
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            placeholder="My Party Room"
          />
          <TouchableOpacity
            style={styles.createBtn}
            onPress={() => {
              const roomId = "room-" + String(Date.now());
              onCreate(roomId, title.trim() || "New Voice Party");
              onClose();
            }}
          >
            <Text style={styles.createText}>Create Room</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.65)", justifyContent: "flex-end" },
  sheet: { backgroundColor: COLORS.bgCard, borderTopLeftRadius: RADIUS.lg, borderTopRightRadius: RADIUS.lg, padding: SPACING.lg, borderTopWidth: 1, borderColor: COLORS.borderSubtle },
  title: { color: COLORS.textPrimary, fontSize: 16, fontWeight: "700", marginBottom: SPACING.md },
  label: { color: COLORS.textSecondary, fontSize: 12, fontWeight: "600", marginBottom: 6 },
  input: { backgroundColor: COLORS.bgPrimary, color: COLORS.textPrimary, paddingHorizontal: 14, paddingVertical: 12, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.borderSubtle, marginBottom: SPACING.md },
  createBtn: { backgroundColor: COLORS.accentIndigo, paddingVertical: 13, borderRadius: RADIUS.md, alignItems: "center" },
  createText: { color: COLORS.textPrimary, fontWeight: "700", fontSize: 14 },
});
