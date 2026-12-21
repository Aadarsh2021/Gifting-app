import { create } from 'zustand';
import { GiftEvent } from '../types';

export interface ComboBannerState {
  id: string;
  senderName: string;
  recipientName?: string;
  giftId: number;
  giftName: string;
  comboCount: number;
  hostPoints: number;
  pkSide?: 'red' | 'blue';
  pkPoints?: number;
}

export interface VipEntranceState {
  id: string;
  userName: string;
  vipTier: number;
  rideName: string;
}

interface GiftState {
  queue: GiftEvent[];
  activeFullGift: GiftEvent | null;
  comboBanner: ComboBannerState | null;
  vipEntrance: VipEntranceState | null;
  marqueeText: string | null;
  enqueueGift: (event: GiftEvent) => void;
  finishActiveGift: () => void;
  clearCombo: () => void;
  clearMarquee: () => void;
  triggerEntrance: (payload: Omit<VipEntranceState, 'id'>) => void;
  clearEntrance: () => void;
}

const isMegaEvent = (e: GiftEvent) =>
  e.giftId >= 6 || e.coinsSpent >= 1000 || e.multiplier > 1;

export const useGiftStore = create<GiftState>((set, get) => ({
  queue: [],
  activeFullGift: null,
  comboBanner: null,
  vipEntrance: null,
  marqueeText: null,
  enqueueGift: (event) => {
    const isMega = isMegaEvent(event);
    const marquee = isMega
      ? `${event.senderName} sent ${event.name}${event.recipientName ? ` to ${event.recipientName}` : ''}${event.multiplier > 1 ? ` (${event.multiplier}x Lucky!)` : ''}!`
      : get().marqueeText;

    const prevCombo = get().comboBanner;
    const incomingCount = event.comboCount ?? 1;
    const sameCombo =
      prevCombo &&
      prevCombo.senderName === event.senderName &&
      prevCombo.giftId === event.giftId &&
      prevCombo.recipientName === event.recipientName;

    const nextCombo: ComboBannerState = {
      id: `${Date.now()}-${Math.random()}`,
      senderName: event.senderName,
      recipientName: event.recipientName,
      giftId: event.giftId,
      giftName: event.name,
      comboCount: sameCombo ? prevCombo.comboCount + incomingCount : incomingCount,
      hostPoints: sameCombo ? prevCombo.hostPoints + event.hostPoints : event.hostPoints,
      pkSide: event.pkSide,
      pkPoints:
        sameCombo && event.pkPoints
          ? (prevCombo.pkPoints ?? 0) + event.pkPoints
          : event.pkPoints,
    };

    const current = get().activeFullGift;
    if (!current) {
      set({ activeFullGift: event, comboBanner: nextCombo, marqueeText: marquee });
    } else if (isMega && !isMegaEvent(current)) {
      // Competitor priority: Luxury / Mega 3D gifts interrupt minor gifts cleanly
      set((s) => ({
        activeFullGift: event,
        queue: [current, ...s.queue.slice(0, 6)],
        comboBanner: nextCombo,
        marqueeText: marquee,
      }));
    } else if (
      !isMega &&
      current.giftId === event.giftId &&
      current.senderName === event.senderName &&
      current.recipientName === event.recipientName
    ) {
      // Rapid same-gift combo: refresh active gift showcase & bump combo banner without stalling queue
      set({
        activeFullGift: { ...event, comboCount: nextCombo.comboCount },
        comboBanner: nextCombo,
        marqueeText: marquee,
      });
    } else {
      set((s) => ({
        queue: [...s.queue.slice(-7), event],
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
  clearMarquee: () => set({ marqueeText: null }),
  triggerEntrance: (payload) =>
    set({
      vipEntrance: {
        ...payload,
        id: `ent-${Date.now()}-${Math.random()}`,
      },
    }),
  clearEntrance: () => set({ vipEntrance: null }),
}));
