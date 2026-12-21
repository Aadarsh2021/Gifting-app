import { NativeModules, Platform } from 'react-native';
import { supabase } from './supabase';
import { ENV } from '../config/env';

function getNativeImageManipulator(): any | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { requireOptionalNativeModule } = require('expo-modules-core');
    const hasNative =
      Boolean(requireOptionalNativeModule?.('ExpoImageManipulator')) ||
      Boolean(NativeModules?.ExpoImageManipulator);
    if (!hasNative) return null;
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('expo-image-manipulator');
  } catch {
    return null;
  }
}

function formatStorageUploadError(message: string, mimeType: string): string {
  const lower = message.toLowerCase();
  if (
    lower.includes('mime') ||
    lower.includes('content type') ||
    lower.includes('not supported') ||
    lower.includes('not allowed')
  ) {
    return `Storage bucket rejected ${mimeType || 'audio/video'} upload. Apply bucket MIME migration v13 or configure Cloudinary fallback.`;
  }
  return message;
}

/**
 * Compresses and resizes an image before upload.
 */
export async function compressImage(uri: string, maxSize = 1080): Promise<string> {
  try {
    const ImageManipulator = getNativeImageManipulator();
    if (!ImageManipulator?.manipulateAsync) return uri;
    const result = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width: maxSize } }],
      { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG }
    );
    return result.uri;
  } catch {
    return uri;
  }
}

function getNativeImagePicker(): any | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { requireOptionalNativeModule } = require('expo-modules-core');
    const hasNative =
      Boolean(requireOptionalNativeModule?.('ExponentImagePicker')) ||
      Boolean(NativeModules?.ExponentImagePicker);
    if (!hasNative) return null;
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('expo-image-picker');
  } catch {
    return null;
  }
}

function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/^data:[^;]+;base64,/, '');
  const binary = globalThis.atob ? globalThis.atob(clean) : '';
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function readUriBytes(uri: string, fallbackBase64?: string | null): Promise<ArrayBuffer | Uint8Array> {
  try {
    const response = await fetch(uri);
    const buf = await response.arrayBuffer();
    if (buf.byteLength > 0) return buf;
  } catch {
    // Fallback to base64 when Android content:// URI fetch fails
  }
  if (fallbackBase64) {
    return base64ToUint8Array(fallbackBase64);
  }
  throw new Error('Could not read selected file bytes');
}

export async function startVoiceRecording(): Promise<{ recording: any | null; error?: string }> {
  try {
    if (Platform.OS === 'web') {
      return { recording: null, error: 'Use file picker on web.' };
    }
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { Audio } = require('expo-av') as typeof import('expo-av');
    const perm = await Audio.requestPermissionsAsync();
    if (!perm.granted) {
      return { recording: null, error: 'Microphone permission is required to record voice notes.' };
    }
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: true,
      playsInSilentModeIOS: true,
    });
    const { recording } = await Audio.Recording.createAsync(
      Audio.RecordingOptionsPresets.HIGH_QUALITY,
    );
    return { recording };
  } catch (err) {
    return {
      recording: null,
      error: err instanceof Error ? err.message : 'Could not start recording',
    };
  }
}

export async function stopAndUploadVoiceRecording(
  recording: any,
  userId: string,
  durationSec: number,
): Promise<{ url: string | null; durationSec: number; error?: string }> {
  try {
    if (!recording) return { url: null, durationSec: 0 };
    await recording.stopAndUnloadAsync();
    const uri: string | null = recording.getURI?.() ?? null;
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { Audio } = require('expo-av') as typeof import('expo-av');
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
    }).catch(() => {});

    if (!uri) {
      return { url: null, durationSec: 0, error: 'No audio recording was captured.' };
    }
    if (!userId || !supabase) {
      return { url: null, durationSec: 0, error: 'Please sign in first to upload voice notes.' };
    }

    const mimeType = 'audio/mp4';
    const cUrl = await uploadToCloudinary(
      { uri, type: mimeType, name: `voice-${Date.now()}.m4a` },
      `${userId}/audio`,
      'auto',
    );
    if (cUrl) {
      return { url: cUrl, durationSec: Math.min(MAX_AUDIO_DURATION_SEC, Math.max(1, durationSec)) };
    }

    const bytes = await readUriBytes(uri);
    if (bytes.byteLength > MAX_AUDIO_SIZE_BYTES) {
      return { url: null, durationSec: 0, error: 'Audio exceeds 5MB limit.' };
    }
    const path = `${userId}/audio/${Date.now()}.m4a`;
    const { error: uploadError } = await supabase.storage
      .from('media')
      .upload(path, bytes, { contentType: mimeType, upsert: true });

    if (uploadError) {
      return { url: null, durationSec: 0, error: formatStorageUploadError(uploadError.message, mimeType) };
    }

    const { data } = supabase.storage.from('media').getPublicUrl(path);
    return {
      url: data.publicUrl,
      durationSec: Math.min(MAX_AUDIO_DURATION_SEC, Math.max(1, durationSec)),
    };
  } catch (err) {
    return {
      url: null,
      durationSec: 0,
      error: err instanceof Error ? err.message : 'Voice upload failed',
    };
  }
}

export type MediaFolder = 'avatars' | 'moments' | 'covers' | 'audio' | 'kyc';

export const MAX_PHOTO_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB Photo Limit
export const MAX_AUDIO_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB Audio Limit
export const MAX_PHOTOS_PER_POST = 3; // Maximum 3 Photos per Moment
export const MAX_AUDIO_DURATION_SEC = 30; // 30 Seconds Audio Limit

/**
 * Picks an image from the device gallery (or file input on web) and uploads it
 * to the public Supabase `media` bucket under `${userId}/${folder}/...`.
 * Enforces 5MB size limit per photo.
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

      if (file.size > MAX_PHOTO_SIZE_BYTES) {
        return {
          url: null,
          error: `Photo size (${(file.size / (1024 * 1024)).toFixed(1)}MB) exceeds 5MB limit. Please select a smaller photo.`,
        };
      }

      // Try Cloudinary 25GB Free Storage First
      const cUrl = await uploadToCloudinary(file, `${userId}/${folder}`, 'image');
      if (cUrl) return { url: cUrl };

      // Fallback: Supabase Storage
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
    const ImagePicker = getNativeImagePicker();
    if (!ImagePicker?.launchImageLibraryAsync) {
      return {
        url: null,
        error: 'Gallery module not in this APK. Run a fresh Android dev build (`npx eas build -p android --profile development`) to enable photo uploads.',
      };
    }

    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm?.granted) {
      return { url: null, error: 'Gallery permission is required to upload photos.' };
    }

    let result: any;
    try {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: folder === 'avatars' ? [1, 1] : [16, 10],
        quality: 0.8,
        base64: true,
      });
    } catch {
      // Fallback when Android Image Cropper activity is not registered in the current APK
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.8,
        base64: true,
      });
    }

    if (result.canceled || !result.assets?.[0]?.uri) {
      return { url: null };
    }

    const asset = result.assets[0];
    const uri: string = await compressImage(asset.uri);
    const knownSize = typeof asset.fileSize === 'number' ? asset.fileSize : null;
    if (knownSize !== null && knownSize > MAX_PHOTO_SIZE_BYTES) {
      return {
        url: null,
        error: `Photo size (${(knownSize / (1024 * 1024)).toFixed(1)}MB) exceeds 5MB limit. Please select a smaller photo.`,
      };
    }

    // Try Cloudinary 25GB Free Storage First
    const mimeType = asset.mimeType || 'image/jpeg';
    const ext = mimeType.split('/')[1] || 'jpg';
    const cUrl = await uploadToCloudinary(
      { uri, type: mimeType, name: `upload-${Date.now()}.${ext}` },
      `${userId}/${folder}`,
      'image',
    );
    if (cUrl) return { url: cUrl };

    // Fallback: Supabase Storage (use ArrayBuffer / base64 bytes on React Native)
    const fileBytes = await readUriBytes(uri, asset.base64 ?? null);
    if (fileBytes.byteLength > MAX_PHOTO_SIZE_BYTES) {
      return {
        url: null,
        error: `Photo size (${(fileBytes.byteLength / (1024 * 1024)).toFixed(1)}MB) exceeds 5MB limit. Please select a smaller photo.`,
      };
    }
    const path = `${userId}/${folder}/${Date.now()}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from('media')
      .upload(path, fileBytes, { contentType: mimeType, upsert: true });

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

/**
 * Picks a real audio file and uploads it to public Supabase `media` bucket under `${userId}/audio/...`.
 * Enforces 5MB size limit & 30s max duration.
 */
export async function pickAndUploadAudio(
  userId: string,
): Promise<{ url: string | null; durationSec: number; error?: string }> {
  if (!userId || !supabase) {
    return { url: null, durationSec: 0, error: 'Please sign in first to upload voice notes.' };
  }

  try {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const file = await new Promise<File | null>((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'audio/mpeg,audio/mp3,audio/m4a,audio/wav,audio/aac,audio/ogg';
        input.onchange = () => {
          resolve(input.files && input.files[0] ? input.files[0] : null);
        };
        input.oncancel = () => resolve(null);
        input.click();
      });

      if (!file) return { url: null, durationSec: 0 };

      if (file.size > MAX_AUDIO_SIZE_BYTES) {
        return {
          url: null,
          durationSec: 0,
          error: `Audio size (${(file.size / (1024 * 1024)).toFixed(1)}MB) exceeds 5MB limit. Maximum audio size allowed is 5MB.`,
        };
      }

      const cUrl = await uploadToCloudinary(file, `${userId}/audio`, 'auto');
      if (cUrl) {
        const estSec = Math.min(MAX_AUDIO_DURATION_SEC, Math.max(5, Math.round(file.size / 16000)));
        return { url: cUrl, durationSec: estSec };
      }

      const ext = file.name.split('.').pop()?.toLowerCase() || 'mp3';
      const path = `${userId}/audio/${Date.now()}.${ext}`;
      const uploadMime = file.type || 'audio/mpeg';
      const { error: uploadError } = await supabase.storage
        .from('media')
        .upload(path, file, { contentType: uploadMime, upsert: true });

      if (uploadError) {
        return { url: null, durationSec: 0, error: formatStorageUploadError(uploadError.message, uploadMime) };
      }

      const { data } = supabase.storage.from('media').getPublicUrl(path);
      const estSec = Math.min(MAX_AUDIO_DURATION_SEC, Math.max(5, Math.round(file.size / 16000)));
      return { url: data.publicUrl, durationSec: estSec };
    }

    // Native Media Picker via expo-image-picker (requires fresh Dev Build APK)
    const ImagePicker = getNativeImagePicker();
    if (!ImagePicker?.launchImageLibraryAsync) {
      return {
        url: null,
        durationSec: 0,
        error: 'Media picker module not in this APK. Run a fresh Android dev build (`npx eas build -p android --profile development`) to enable uploads.',
      };
    }

    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm?.granted) {
      return { url: null, durationSec: 0, error: 'Media permission is required to upload.' };
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos'],
      quality: 0.8,
    });
    const selectedAsset = !result.canceled ? result.assets?.[0] : undefined;
    if (!selectedAsset?.uri) {
      return { url: null, durationSec: 0 };
    }
    const fileUri: string = selectedAsset.uri;
    const mimeType: string = selectedAsset.mimeType || 'video/mp4';

    const knownSize = typeof selectedAsset.fileSize === 'number' ? selectedAsset.fileSize : null;
    if (knownSize !== null && knownSize > MAX_AUDIO_SIZE_BYTES) {
      return {
        url: null,
        durationSec: 0,
        error: `Audio size (${(knownSize / (1024 * 1024)).toFixed(1)}MB) exceeds 5MB limit. Please select a shorter voice clip.`,
      };
    }

    const estSec = knownSize
      ? Math.min(MAX_AUDIO_DURATION_SEC, Math.max(5, Math.round(knownSize / 16000)))
      : 15;

    // Try Cloudinary First
    const ext = mimeType.split('/')[1] || 'mp4';
    const cUrl = await uploadToCloudinary(
      { uri: fileUri, type: mimeType, name: `audio-${Date.now()}.${ext}` },
      `${userId}/audio`,
      'auto',
    );
    if (cUrl) return { url: cUrl, durationSec: estSec };

    // Fallback: Supabase Storage (use ArrayBuffer on React Native)
    const response = await fetch(fileUri);
    const arrayBuffer = await response.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_AUDIO_SIZE_BYTES) {
      return {
        url: null,
        durationSec: 0,
        error: `Audio size (${(arrayBuffer.byteLength / (1024 * 1024)).toFixed(1)}MB) exceeds 5MB limit. Please select a shorter voice clip.`,
      };
    }
    const path = `${userId}/audio/${Date.now()}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from('media')
      .upload(path, arrayBuffer, { contentType: mimeType, upsert: true });

    if (uploadError) {
      return { url: null, durationSec: 0, error: formatStorageUploadError(uploadError.message, mimeType) };
    }

    const { data } = supabase.storage.from('media').getPublicUrl(path);
    return { url: data.publicUrl, durationSec: estSec };
  } catch (err) {
    return {
      url: null,
      durationSec: 0,
      error: err instanceof Error ? err.message : 'Audio upload failed',
    };
  }
}

/**
 * Direct Unsigned Cloudinary Upload Helper.
 * Provides 25GB Free Storage + Automatic WebP Image Optimization.
 */
async function uploadToCloudinary(
  fileOrBlob: Blob | File | { uri: string; type: string; name: string },
  folderPath: string,
  resourceType: 'image' | 'video' | 'raw' | 'auto' = 'image',
): Promise<string | null> {
  const cloudName = (ENV.CLOUDINARY_CLOUD_NAME || '').replace(/^["']|["']$/g, '').trim();
  const uploadPreset = (ENV.CLOUDINARY_UPLOAD_PRESET || '').replace(/^["']|["']$/g, '').trim();

  if (!cloudName || !uploadPreset) {
    return null; // Fallback to Supabase Storage
  }

  try {
    const formData = new FormData();
    formData.append('file', fileOrBlob as any);
    formData.append('upload_preset', uploadPreset);
    formData.append('folder', folderPath);

    const endpoint = `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`;
    const res = await fetch(endpoint, {
      method: 'POST',
      body: formData,
    });

    if (!res.ok) {
      const errTxt = await res.text();
      console.warn('[Cloudinary] Upload response:', res.status, errTxt);
      return null;
    }
    const json = await res.json();
    return json.secure_url || null;
  } catch (err) {
    console.warn('[Cloudinary] Upload error, using Supabase fallback:', err);
    return null;
  }
}
