import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Text, View } from 'react-native';
import { COLORS } from '../theme/tokens';
import AuthScreen from '../screens/AuthScreen';
import ExploreScreen from '../screens/ExploreScreen';
import VoiceRoomScreen from '../screens/VoiceRoomScreen';
import WalletScreen from '../screens/WalletScreen';

export type RootStackParamList = {
  Auth: undefined;
  MainTabs: undefined;
  VoiceRoom: { roomId: string; title: string };
};

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator<RootStackParamList>();

function PlaceholderScreen({ label }: { label: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bgPrimary, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: COLORS.textPrimary, fontSize: 16, fontWeight: '600' }}>{label}</Text>
      <Text style={{ color: COLORS.textSecondary, marginTop: 6 }}>Ready for Stitch UI implementation</Text>
    </View>
  );
}

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: COLORS.bgCard,
          borderTopColor: COLORS.borderSubtle,
          height: 62,
          paddingBottom: 8,
        },
        tabBarActiveTintColor: COLORS.accentIndigo,
        tabBarInactiveTintColor: COLORS.textSecondary,
      }}
    >
      <Tab.Screen name="Party" component={ExploreScreen} />
      <Tab.Screen name="Moments">{() => <PlaceholderScreen label="Moments Feed" />}</Tab.Screen>
      <Tab.Screen name="GoLive">{() => <PlaceholderScreen label="Go Live (+) Launcher" />}</Tab.Screen>
      <Tab.Screen name="Chat">{() => <PlaceholderScreen label="Chat & 1v1 VoIP" />}</Tab.Screen>
      <Tab.Screen name="Me" component={WalletScreen} />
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
