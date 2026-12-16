import { AppSliceCreator, CallsUiSlice } from './types';

export const createCallsUiSlice: AppSliceCreator<CallsUiSlice> = (set) => ({
  activeLanguage: 'All',
  appTheme: 'midnight',
  unreadDmCount: 0,
  dmBanner: null,
  incomingCall: null,
  activeCallSession: null,
  callStatusEvent: null,
  setAppTheme: (theme) => set({ appTheme: theme }),
  setActiveLanguage: (lang) => set({ activeLanguage: lang }),
  setUnreadDmCount: (unreadDmCount) => set({ unreadDmCount }),
  setDmBanner: (dmBanner) => set({ dmBanner }),
  setIncomingCall: (incomingCall) => set({ incomingCall }),
  setActiveCallSession: (activeCallSession) => set({ activeCallSession }),
  setCallStatusEvent: (callStatusEvent) => set({ callStatusEvent }),
});
