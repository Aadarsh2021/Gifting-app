import { Platform, Vibration } from 'react-native';
import * as Haptics from 'expo-haptics';

let webTimer: ReturnType<typeof setInterval> | null = null;
let nativeTimer: ReturnType<typeof setInterval> | null = null;
let webAudioCtx: AudioContext | null = null;

export function startIncomingRingtone(): void {
  stopIncomingRingtone();

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      webAudioCtx = ctx;

      const playRingBurst = () => {
        if (!webAudioCtx || webAudioCtx.state === 'closed') return;
        if (webAudioCtx.state === 'suspended') {
          void webAudioCtx.resume().catch(() => undefined);
        }
        const now = webAudioCtx.currentTime;
        const osc1 = webAudioCtx.createOscillator();
        const osc2 = webAudioCtx.createOscillator();
        const gain = webAudioCtx.createGain();
        osc1.type = 'sine';
        osc2.type = 'sine';
        osc1.frequency.setValueAtTime(523.25, now);
        osc2.frequency.setValueAtTime(659.25, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.12, now + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(webAudioCtx.destination);
        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 0.7);
        osc2.stop(now + 0.7);
      };

      playRingBurst();
      webTimer = setInterval(playRingBurst, 1600);
    } catch {
      // Ignore autoplay blocks until user interacts
    }
    return;
  }

  // Native (Android / iOS): vibration pattern + haptic pulse
  try {
    Vibration.vibrate([400, 300, 400, 1200], true);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
    nativeTimer = setInterval(() => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
    }, 1800);
  } catch {
    // Ignore on unsupported devices
  }
}

export function stopIncomingRingtone(): void {
  if (webTimer) {
    clearInterval(webTimer);
    webTimer = null;
  }
  if (nativeTimer) {
    clearInterval(nativeTimer);
    nativeTimer = null;
  }
  if (webAudioCtx) {
    try {
      void webAudioCtx.close();
    } catch {
      // Ignore
    }
    webAudioCtx = null;
  }
  if (Platform.OS !== 'web') {
    try {
      Vibration.cancel();
    } catch {
      // Ignore
    }
  }
}
