import 'react-native-gesture-handler';
import React, { useEffect, useState } from 'react';
import { View, StyleSheet, Platform } from 'react-native';
import { registerRootComponent } from 'expo';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { configureLiveKitLogging, registerGlobals } from './src/services/livekit';
import RootNavigator from './src/navigation/RootNavigator';
import BootSplash from './src/components/BootSplash';
import { configureForegroundNotifications } from './src/services/notifications';
import * as Sentry from '@sentry/react-native';
import AppErrorBoundary from './src/components/AppErrorBoundary';
import { ENV } from './src/config/env';
import { getSupabaseAccessToken } from './src/services/supabase';
import { useAppStore } from './src/store/useAppStore';
import { COLORS } from './src/theme/tokens';

try {
  registerGlobals();
  configureLiveKitLogging();
} catch (err) {
  console.warn('LiveKit registerGlobals warning:', err);
}

configureForegroundNotifications();

// Note: DSN needs to be added in .env as EXPO_PUBLIC_SENTRY_DSN
Sentry.init({
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN || '',
  tracesSampleRate: __DEV__ ? 0.1 : 0.2,
});

function App() {
  const [showBoot, setShowBoot] = useState(true);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    let cachedToken = '';
    const refreshToken = () => {
      void getSupabaseAccessToken().then((t) => {
        if (t) cachedToken = t;
      });
    };
    refreshToken();
    const timer = setInterval(refreshToken, 30000);

    const handleBeforeUnload = () => {
      const currentUser = useAppStore.getState().user;
      const hasLiveRoom =
        !!currentUser && useAppStore.getState().rooms.some((r) => r.hostId === currentUser.id);
      if (!hasLiveRoom || !cachedToken) return;
      try {
        void fetch(`${ENV.API_URL}/api/rooms/end-my-live`, {
          method: 'POST',
          keepalive: true,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${cachedToken}`,
          },
          body: '{}',
        });
      } catch {
        // Ignore unload fetch errors
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      clearInterval(timer);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <AppErrorBoundary>
          <StatusBar style="light" />
          <View style={Platform.OS === 'web' ? styles.webContainer : styles.root}>
            <RootNavigator />
            {showBoot ? <BootSplash onFinish={() => setShowBoot(false)} /> : null}
          </View>
        </AppErrorBoundary>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bgPrimary },
  webContainer: {
    width: '100%',
    maxWidth: 430,
    height: '100vh' as any,
    maxHeight: 926,
    alignSelf: 'center',
    overflow: 'hidden',
    backgroundColor: COLORS.bgPrimary,
    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    marginVertical: 'auto',
  },
});

registerRootComponent(App);

export default App;
