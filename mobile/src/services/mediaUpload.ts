import { Platform } from 'react-native';
import { supabase } from './supabase';

export type MediaFolder = 'avatars' | 'moments' | 'covers';

/**
 * Picks an image from the device gallery (or file input on web) and uploads it
 * to the public Supabase `media` bucket under `${userId}/${folder}/...`.
 * Returns the public URL, or null if the user cancelled.
 */
export async function pickAndUploadImage(
  userId: string,
  folder: MediaFolder,
): Promise<{ url: string | null; error?: string }> {
  if (!userId || !supabase) {
    return { url: null, error: 'Please sign in first to upload photos.' };
  }

  try {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const file = await new Promise<File | null>((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/jpeg,image/png,image/webp,image/gif';
        input.onchange = () => {
          resolve(input.files && input.files[0] ? input.files[0] : null);
        };
        input.oncancel = () => resolve(null);
        input.click();
      });

      if (!file) return { url: null };

      const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
      const path = `${userId}/${folder}/${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from('media')
        .upload(path, file, { contentType: file.type || 'image/jpeg', upsert: true });

      if (uploadError) {
        return { url: null, error: uploadError.message };
      }

      const { data } = supabase.storage.from('media').getPublicUrl(path);
      return { url: data.publicUrl };
    }

    // Native (Android / iOS) via expo-image-picker
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const ImagePicker = require('expo-image-picker');
    if (!ImagePicker?.launchImageLibraryAsync) {
      return { url: null, error: 'Image picker unavailable. Rebuild dev client to enable gallery.' };
    }

    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm?.granted) {
      return { url: null, error: 'Gallery permission is required to upload photos.' };
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: folder === 'avatars' ? [1, 1] : [16, 10],
      quality: 0.8,
    });

    if (result.canceled || !result.assets?.[0]?.uri) {
      return { url: null };
    }

    const asset = result.assets[0];
    const uri: string = asset.uri;
    const response = await fetch(uri);
    const blob = await response.blob();
    const mimeType = asset.mimeType || 'image/jpeg';
    const ext = mimeType.split('/')[1] || 'jpg';
    const path = `${userId}/${folder}/${Date.now()}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from('media')
      .upload(path, blob, { contentType: mimeType, upsert: true });

    if (uploadError) {
      return { url: null, error: uploadError.message };
    }

    const { data } = supabase.storage.from('media').getPublicUrl(path);
    return { url: data.publicUrl };
  } catch (err) {
    return {
      url: null,
      error: err instanceof Error ? err.message : 'Photo upload failed',
    };
  }
}
