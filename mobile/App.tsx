import 'react-native-gesture-handler';
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import { registerRootComponent } from 'expo';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { registerGlobals } from './src/services/livekit';
import RootNavigator from './src/navigation/RootNavigator';
import BootSplash from './src/components/BootSplash';
import { configureForegroundNotifications } from './src/services/notifications';
import { ENV } from './src/config/env';
import { getSupabaseAccessToken } from './src/services/supabase';
import { useAppStore } from './src/store/useAppStore';

try {
  registerGlobals();
} catch (err) {
  console.warn('LiveKit registerGlobals warning:', err);
}

configureForegroundNotifications();

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.errorBox}>
          <Text style={styles.errorTitle}>App Error</Text>
          <Text style={styles.errorMsg}>{this.state.message}</Text>
        </View>
      );
    }
    return this.props.children;
  }
}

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
          <RootNavigator />
          {showBoot ? <BootSplash onFinish={() => setShowBoot(false)} /> : null}
        </AppErrorBoundary>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0B0F19' },
  errorBox: { flex: 1, backgroundColor: '#0B0F19', alignItems: 'center', justifyContent: 'center', padding: 24 },
  errorTitle: { color: '#EF4444', fontSize: 18, fontWeight: '700', marginBottom: 8 },
  errorMsg: { color: '#F8FAFC', fontSize: 13, textAlign: 'center' },
});

registerRootComponent(App);

export default App;
