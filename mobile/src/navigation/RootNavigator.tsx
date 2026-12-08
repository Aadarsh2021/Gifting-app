import React, { useState } from 'react';
import { NavigationContainer, useNavigation } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator, NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, View, TouchableOpacity, StyleSheet } from 'react-native';
import { LinearGradient } from '../components/LinearGradient';
import { PartyPopper, Sparkles, Plus, MessageCircle, User } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import AuthScreen from '../screens/AuthScreen';
import ExploreScreen from '../screens/ExploreScreen';
import VoiceRoomScreen from '../screens/VoiceRoomScreen';
import WalletScreen from '../screens/WalletScreen';
import MomentsScreen from '../screens/MomentsScreen';
import GoLiveModal from '../components/GoLiveModal';

export type RootStackParamList = {
  Auth: undefined;
  MainTabs: undefined;
  VoiceRoom: { roomId: string; title: string };
};

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator<RootStackParamList>();

function ChatScreenPlaceholder() {
  return (
    <View style={styles.chatContainer}>
      <Text style={styles.chatHeader}>Messages &amp; 1v1 VoIP</Text>
      <View style={styles.chatCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>A</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.chatName}>Ananya • VIP 4</Text>
          <Text style={styles.chatPreview}>Join Bollywood Jam — 15 seats open!</Text>
        </View>
        <Text style={styles.chatTime}>2m</Text>
      </View>
      <View style={styles.chatCard}>
        <View style={[styles.avatar, { backgroundColor: COLORS.accentMagentaDeep }]}>
          <Text style={styles.avatarText}>K</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.chatName}>Kabir • Family Leader</Text>
          <Text style={styles.chatPreview}>Ready for 1v1 PK tonight?</Text>
        </View>
        <Text style={styles.chatTime}>14m</Text>
      </View>
    </View>
  );
}

function GoLiveLauncher() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [modalVisible, setModalVisible] = useState(true);

  return (
    <View style={styles.goLiveWrap}>
      <Text style={styles.goLiveTitle}>Start Your Live Voice Party</Text>
      <Text style={styles.goLiveSub}>Up to 30 Mic Seats • AI Noise Cancellation • PK Ready</Text>
      <TouchableOpacity onPress={() => setModalVisible(true)}>
        <LinearGradient
          colors={[COLORS.accentIndigoGlow, COLORS.accentMagenta]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.goLiveCta}
        >
          <Plus size={18} color={COLORS.textPrimary} />
          <Text style={styles.goLiveCtaText}>Create Party Room</Text>
        </LinearGradient>
      </TouchableOpacity>
      <GoLiveModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        onCreate={(roomId, title) => navigation.navigate('VoiceRoom', { roomId, title })}
      />
    </View>
  );
}

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: COLORS.bgPrimary,
          borderTopColor: COLORS.borderSubtle,
          borderTopWidth: 0.7,
          height: 66,
          paddingBottom: 8,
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
        options={{ tabBarIcon: ({ color, size }) => <MessageCircle color={color} size={size - 1} /> }}
      >
        {() => <ChatScreenPlaceholder />}
      </Tab.Screen>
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
  goLiveWrap: { flex: 1, backgroundColor: COLORS.bgPrimary, alignItems: 'center', justifyContent: 'center', padding: SPACING.xl, gap: 10 },
  goLiveTitle: { color: COLORS.textPrimary, fontSize: 20, fontWeight: '800' },
  goLiveSub: { color: COLORS.textSecondary, fontSize: 12.5, textAlign: 'center', marginBottom: 8 },
  goLiveCta: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 24, paddingVertical: 14, borderRadius: RADIUS.full },
  goLiveCtaText: { color: COLORS.textPrimary, fontWeight: '800', fontSize: 15 },
  chatContainer: { flex: 1, backgroundColor: COLORS.bgPrimary, paddingTop: 54, paddingHorizontal: SPACING.lg, gap: 12 },
  chatHeader: { color: COLORS.textPrimary, fontSize: 22, fontWeight: '800', marginBottom: 4 },
  chatCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: COLORS.bgCard, padding: 14, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.borderSubtle },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.accentIndigo, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: COLORS.textPrimary, fontWeight: '800', fontSize: 16 },
  chatName: { color: COLORS.textPrimary, fontWeight: '700', fontSize: 14 },
  chatPreview: { color: COLORS.textSecondary, fontSize: 12.5, marginTop: 2 },
  chatTime: { color: COLORS.textSecondary, fontSize: 11 },
});
