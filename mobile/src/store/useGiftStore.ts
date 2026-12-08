import { create } from 'zustand';
import { GiftEvent } from '../types';

interface GiftState {
  queue: GiftEvent[];
  activeFullGift: GiftEvent | null;
  comboBanner: string | null;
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

    if (!isMega) {
      set({
        comboBanner: `${event.senderName} sent ${event.name} • +${event.hostPoints} pts`,
        marqueeText: marquee,
      });
      return;
    }

    const current = get().activeFullGift;
    if (!current) {
      set({ activeFullGift: event, marqueeText: marquee });
    } else {
      set((s) => ({ queue: [...s.queue, event], marqueeText: marquee }));
    }
  },
  finishActiveGift: () => {
    const [next, ...rest] = get().queue;
    set({ activeFullGift: next ?? null, queue: rest });
  },
  clearCombo: () => set({ comboBanner: null }),
}));
