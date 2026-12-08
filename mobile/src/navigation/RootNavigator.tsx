import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Text, View } from 'react-native';
import { Compass, Flame, PlusCircle, MessageCircle, User } from 'lucide-react-native';
import { COLORS } from '../theme/tokens';
import AuthScreen from '../screens/AuthScreen';
import ExploreScreen from '../screens/ExploreScreen';
import MomentsScreen from '../screens/MomentsScreen';
import GoLiveScreen from '../screens/GoLiveScreen';
import VoiceRoomScreen from '../screens/VoiceRoomScreen';
import WalletScreen from '../screens/WalletScreen';

export type RootStackParamList = {
  Auth: undefined;
  MainTabs: undefined;
  VoiceRoom: { roomId: string; title: string };
};

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator<RootStackParamList>();

function ChatPlaceholderScreen() {
  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bgPrimary, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: COLORS.textPrimary, fontSize: 16, fontWeight: '600' }}>Chat &amp; 1v1 VoIP</Text>
      <Text style={{ color: COLORS.textSecondary, marginTop: 6 }}>Direct messages &amp; private audio calls</Text>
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
      <Tab.Screen
        name="Party"
        component={ExploreScreen}
        options={{ tabBarIcon: ({ color, size }) => <Compass color={color} size={size} /> }}
      />
      <Tab.Screen
        name="Moments"
        component={MomentsScreen}
        options={{ tabBarIcon: ({ color, size }) => <Flame color={color} size={size} /> }}
      />
      <Tab.Screen
        name="GoLive"
        component={GoLiveScreen}
        options={{ tabBarIcon: ({ color, size }) => <PlusCircle color={color} size={size} /> }}
      />
      <Tab.Screen
        name="Chat"
        component={ChatPlaceholderScreen}
        options={{ tabBarIcon: ({ color, size }) => <MessageCircle color={color} size={size} /> }}
      />
      <Tab.Screen
        name="Me"
        component={WalletScreen}
        options={{ tabBarIcon: ({ color, size }) => <User color={color} size={size} /> }}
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
