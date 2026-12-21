import React from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { X } from 'lucide-react-native';
import { AppDialogCard, AppDialogConfig } from '../../../components/AppDialog';
import { INDIAN_LANGUAGES } from '../../../data/catalog';
import { COLORS } from '../../../theme/tokens';
import { VIBE_OPTIONS } from '../constants';
import { walletStyles as styles } from '../styles';

interface EditProfileModalProps {
  visible: boolean;
  onClose: () => void;
  modalMaxWidth: number;
  height: number;
  horizontalPad: number;
  bottomInset: number;
  draftName: string;
  setDraftName: (v: string) => void;
  draftCity: string;
  setDraftCity: (v: string) => void;
  draftLang: string;
  setDraftLang: (v: string) => void;
  draftBio: string;
  setDraftBio: (v: string) => void;
  draftVibes: string[];
  setDraftVibes: React.Dispatch<React.SetStateAction<string[]>>;
  onSave: () => void;
  sheetDialog: AppDialogConfig | null;
  onCloseSheetDialog: () => void;
}

export function EditProfileModal({
  visible,
  onClose,
  modalMaxWidth,
  height,
  horizontalPad,
  bottomInset,
  draftName,
  setDraftName,
  draftCity,
  setDraftCity,
  draftLang,
  setDraftLang,
  draftBio,
  setDraftBio,
  draftVibes,
  setDraftVibes,
  onSave,
  sheetDialog,
  onCloseSheetDialog,
}: EditProfileModalProps) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View
          style={[
            styles.sheet,
            {
              maxWidth: modalMaxWidth,
              maxHeight: Math.min(Math.round(height * 0.84), 560),
              paddingHorizontal: horizontalPad,
              paddingBottom: Math.max(bottomInset + 16, 24),
            },
          ]}
        >
          <View style={styles.handle} />
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>Edit profile</Text>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <X size={16} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ gap: 11 }}
          >
            <Text style={styles.fieldLabel}>Stage name</Text>
            <TextInput
              value={draftName}
              onChangeText={setDraftName}
              placeholder="Stage name"
              placeholderTextColor="#5C6478"
              style={styles.fieldInput}
            />

            <Text style={styles.fieldLabel}>City</Text>
            <TextInput
              value={draftCity}
              onChangeText={setDraftCity}
              placeholder="Mumbai, IN"
              placeholderTextColor="#5C6478"
              style={styles.fieldInput}
            />

            <Text style={styles.fieldLabel}>Language</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {INDIAN_LANGUAGES.map((lang) => {
                const active = draftLang === lang;
                return (
                  <TouchableOpacity
                    key={lang}
                    onPress={() => setDraftLang(lang)}
                    style={[styles.langChip, active && styles.langChipActive]}
                  >
                    <Text style={[styles.langChipText, active && { color: '#05060A' }]}>{lang}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={styles.fieldLabel}>Bio</Text>
            <TextInput
              value={draftBio}
              onChangeText={setDraftBio}
              placeholder="Tell people about your rooms & vibes..."
              placeholderTextColor="#5C6478"
              multiline
              maxLength={140}
              style={[styles.fieldInput, { minHeight: 68, textAlignVertical: 'top' }]}
            />

            <Text style={styles.fieldLabel}>Vibe tags (up to 5)</Text>
            <View style={styles.vibeTagRow}>
              {VIBE_OPTIONS.map((tag) => {
                const selected = draftVibes.includes(tag);
                return (
                  <TouchableOpacity
                    key={tag}
                    onPress={() =>
                      setDraftVibes((prev) =>
                        prev.includes(tag)
                          ? prev.filter((t) => t !== tag)
                          : prev.length < 5
                            ? [...prev, tag]
                            : prev,
                      )
                    }
                    style={[styles.langChip, selected && styles.langChipActive]}
                  >
                    <Text style={[styles.langChipText, selected && { color: '#05060A' }]}>{tag}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>

          <TouchableOpacity style={[styles.saveBtn, { marginTop: 12 }]} onPress={onSave}>
            <Text style={styles.saveBtnText}>Save changes</Text>
          </TouchableOpacity>
        </View>
        {sheetDialog ? <AppDialogCard {...sheetDialog} onClose={onCloseSheetDialog} /> : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}
