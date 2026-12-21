import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useAppStore } from '../store/useAppStore';

type WebAudioContextCtor = typeof AudioContext;

function getWebAudioContext(): AudioContext | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: WebAudioContextCtor;
    webkitAudioContext?: WebAudioContextCtor;
  };
  const Ctor = win.AudioContext || win.webkitAudioContext;
  if (!Ctor) return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

function playWebToneSequence(isMega: boolean) {
  const ctx = getWebAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
    const now = ctx.currentTime;
    const notes = isMega
      ? [523.25, 659.25, 783.99, 1046.5, 1318.51]
      : [659.25, 880, 1174.66];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isMega ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.001, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(isMega ? 0.12 : 0.08, now + idx * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + (isMega ? 0.42 : 0.24));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + (isMega ? 0.45 : 0.26));
    });

    setTimeout(() => {
      ctx.close().catch(() => undefined);
    }, 1200);
  } catch {
    // Ignore autoplay-locked audio errors on web
  }
}

export async function triggerGiftFeedback(isMega: boolean): Promise<void> {
  if (useAppStore.getState().soundEnabled === false) {
    return;
  }
  if (Platform.OS === 'web') {
    playWebToneSequence(isMega);
    return;
  }

  try {
    if (isMega) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  } catch {
    // Ignore haptic errors on unsupported devices
  }
}
