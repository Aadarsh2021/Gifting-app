import { create } from 'zustand';
import { GiftEvent } from '../types';

export interface ComboBannerState {
  id: string;
  senderName: string;
  giftName: string;
  comboCount: number;
  hostPoints: number;
}

interface GiftState {
  queue: GiftEvent[];
  activeFullGift: GiftEvent | null;
  comboBanner: ComboBannerState | null;
  marqueeText: string | null;
  enqueueGift: (event: GiftEvent) => void;
  finishActiveGift: () => void;
  clearCombo: () => void;
}

export const useGiftStore = create<GiftState>((set, get) => ({
  queue: [],
  activeFullGift: null,
  comboBanner: null,
  marqueeText: null,
  enqueueGift: (event) => {
    const isMega = event.coinsSpent >= 1000 || event.multiplier > 1;
    const marquee = isMega
      ? `${event.senderName} sent ${event.name}${event.multiplier > 1 ? ` (${event.multiplier}x Lucky!)` : ''}!`
      : get().marqueeText;

    const prevCombo = get().comboBanner;
    const incomingCount = event.comboCount ?? 1;
    const sameCombo =
      prevCombo &&
      prevCombo.senderName === event.senderName &&
      prevCombo.giftName === event.name;

    const nextCombo: ComboBannerState = {
      id: String(Date.now()),
      senderName: event.senderName,
      giftName: event.name,
      comboCount: sameCombo ? prevCombo.comboCount + incomingCount : incomingCount,
      hostPoints: sameCombo ? prevCombo.hostPoints + event.hostPoints : event.hostPoints,
    };

    if (!isMega) {
      set({
        comboBanner: nextCombo,
        marqueeText: marquee,
      });
      return;
    }

    const current = get().activeFullGift;
    if (!current) {
      set({ activeFullGift: event, comboBanner: nextCombo, marqueeText: marquee });
    } else {
      set((s) => ({
        queue: [...s.queue, event],
        comboBanner: nextCombo,
        marqueeText: marquee,
      }));
    }
  },
  finishActiveGift: () => {
    const [next, ...rest] = get().queue;
    set({ activeFullGift: next ?? null, queue: rest });
  },
  clearCombo: () => set({ comboBanner: null }),
}));
