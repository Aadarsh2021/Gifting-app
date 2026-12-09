import React, { useState } from 'react';
import { NavigationContainer, useNavigation } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator, NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, View, TouchableOpacity, StyleSheet } from 'react-native';
import { LinearGradient } from '../components/LinearGradient';
import { PartyPopper, Sparkles, Plus, MessageCircle, User, Radio, Swords, Gamepad2 } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import AuthScreen from '../screens/AuthScreen';
import ExploreScreen from '../screens/ExploreScreen';
import VoiceRoomScreen from '../screens/VoiceRoomScreen';
import WalletScreen from '../screens/WalletScreen';
import MomentsScreen from '../screens/MomentsScreen';
import ChatScreen from '../screens/ChatScreen';
import GoLiveModal, { GoLivePayload } from '../components/GoLiveModal';
import { useAppStore } from '../store/useAppStore';
import { AppLanguage } from '../types';

export type RootStackParamList = {
  Auth: undefined;
  MainTabs: undefined;
  VoiceRoom: {
    roomId: string;
    title: string;
    seatCount?: number;
    hostName?: string;
    category?: 'Party' | 'PK' | 'Game';
  };
};

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator<RootStackParamList>();

function GoLiveLauncher() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const { user, addRoom } = useAppStore();
  const [modalVisible, setModalVisible] = useState(false);

  const launchRoom = ({
    roomId,
    title,
    category,
    language,
    seatCount,
    isFamilyOnly,
  }: GoLivePayload) => {
    const hostName = user?.name || 'You';
    addRoom({
      id: roomId,
      title,
      lang: language,
      host: hostName,
      listeners: 1,
      category,
      isFamilyOnly,
      coverImage: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=600&q=75',
      hostAvatar: 'https://i.pravatar.cc/120?u=indigo-you',
      speakerAvatars: ['https://i.pravatar.cc/100?u=indigo-you'],
    });
    navigation.navigate('VoiceRoom', { roomId, title, seatCount, hostName, category });
  };

  const quickLaunch = (title: string, category: 'Party' | 'PK' | 'Game', seatCount: number) => {
    const roomId = `room-${Math.floor(1000 + Math.random() * 9000)}`;
    launchRoom({
      roomId,
      title,
      category,
      language: (user?.language as AppLanguage) || 'Hindi',
      seatCount,
    });
  };

  return (
    <View style={[styles.goLiveWrap, { paddingTop: Math.max(insets.top + 16, 32) }]}>
      <Text style={styles.goLiveTitle}>Start Your Live Room</Text>
      <Text style={styles.goLiveSub}>Up to 15 Mic Seats • AI Noise Cancellation • 75% Host Split</Text>

      <View style={styles.presetRow}>
        <TouchableOpacity style={styles.presetCard} onPress={() => quickLaunch('Chill Voice Party', 'Party', 12)}>
          <Radio size={20} color={COLORS.accentIndigoGlow} />
          <Text style={styles.presetTitle}>Voice Party</Text>
          <Text style={styles.presetSub}>12 Mic Seats</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.presetCard} onPress={() => quickLaunch('1v1 PK Arena', 'PK', 8)}>
          <Swords size={20} color={COLORS.accentMagenta} />
          <Text style={styles.presetTitle}>PK Arena</Text>
          <Text style={styles.presetSub}>8 Mics • 3m PK</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.presetCard} onPress={() => quickLaunch('Greedy & Ludo Room', 'Game', 8)}>
          <Gamepad2 size={20} color={COLORS.emerald} />
          <Text style={styles.presetTitle}>Game Room</Text>
          <Text style={styles.presetSub}>8 Mics • Coin Games</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity activeOpacity={0.9} onPress={() => setModalVisible(true)}>
        <LinearGradient
          colors={[COLORS.accentIndigoGlow, COLORS.accentMagenta]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.goLiveCta}
        >
          <Plus size={18} color={COLORS.textPrimary} />
          <Text style={styles.goLiveCtaText}>Customize &amp; Go Live</Text>
        </LinearGradient>
      </TouchableOpacity>

      <GoLiveModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        onCreate={launchRoom}
      />
    </View>
  );
}

function MainTabs() {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 8);

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: COLORS.bgPrimary,
          borderTopColor: COLORS.borderSubtle,
          borderTopWidth: 0.7,
          height: 58 + bottomPad,
          paddingBottom: bottomPad,
          paddingTop: 6,
        },
        tabBarActiveTintColor: COLORS.accentIndigoGlow,
        tabBarInactiveTintColor: COLORS.textSecondary,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}
    >
      <Tab.Screen
        name="Party"
        component={ExploreScreen}
        options={{ tabBarIcon: ({ color, size }) => <PartyPopper color={color} size={size - 1} /> }}
      />
      <Tab.Screen
        name="Moments"
        component={MomentsScreen}
        options={{ tabBarIcon: ({ color, size }) => <Sparkles color={color} size={size - 1} /> }}
      />
      <Tab.Screen
        name="GoLive"
        options={{
          tabBarLabel: () => null,
          tabBarIcon: () => (
            <LinearGradient
              colors={[COLORS.accentIndigoGlow, COLORS.accentMagenta]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.centerPlus}
            >
              <Plus size={24} color={COLORS.textPrimary} strokeWidth={2.8} />
            </LinearGradient>
          ),
        }}
      >
        {() => <GoLiveLauncher />}
      </Tab.Screen>
      <Tab.Screen
        name="Chat"
        component={ChatScreen}
        options={{ tabBarIcon: ({ color, size }) => <MessageCircle color={color} size={size - 1} /> }}
      />
      <Tab.Screen
        name="Me"
        component={WalletScreen}
        options={{ tabBarIcon: ({ color, size }) => <User color={color} size={size - 1} /> }}
      />
    </Tab.Navigator>
  );
}

export default function RootNavigator() {
  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName="Auth" screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Auth" component={AuthScreen} />
        <Stack.Screen name="MainTabs" component={MainTabs} />
        <Stack.Screen name="VoiceRoom" component={VoiceRoomScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  centerPlus: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
    borderWidth: 2,
    borderColor: COLORS.bgPrimary,
  },
  goLiveWrap: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
    gap: 12,
  },
  goLiveTitle: { color: COLORS.textPrimary, fontSize: 22, fontWeight: '800', textAlign: 'center' },
  goLiveSub: { color: COLORS.textSecondary, fontSize: 12.5, textAlign: 'center', marginBottom: 6 },
  presetRow: { flexDirection: 'row', gap: 10, width: '100%', maxWidth: 480, marginBottom: 8 },
  presetCard: {
    flex: 1,
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 6,
  },
  presetTitle: { color: COLORS.textPrimary, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  presetSub: { color: COLORS.textSecondary, fontSize: 10.5, textAlign: 'center' },
  goLiveCta: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 26, paddingVertical: 14, borderRadius: RADIUS.full },
  goLiveCtaText: { color: COLORS.textPrimary, fontWeight: '800', fontSize: 15 },
});
