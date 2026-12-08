import React, { useState } from "react";
import { NavigationContainer, useNavigation } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator, NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Text, View, TouchableOpacity } from "react-native";
import { Compass, Flame, PlusCircle, MessageCircle, User } from "lucide-react-native";
import { COLORS, RADIUS } from "../theme/tokens";
import AuthScreen from "../screens/AuthScreen";
import ExploreScreen from "../screens/ExploreScreen";
import VoiceRoomScreen from "../screens/VoiceRoomScreen";
import WalletScreen from "../screens/WalletScreen";
import MomentsScreen from "../screens/MomentsScreen";
import GoLiveModal from "../components/GoLiveModal";

export type RootStackParamList = {
  Auth: undefined;
  MainTabs: undefined;
  VoiceRoom: { roomId: string; title: string };
};

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator<RootStackParamList>();

function PlaceholderScreen({ label }: { label: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bgPrimary, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: COLORS.textPrimary, fontSize: 16, fontWeight: "600" }}>{label}</Text>
      <Text style={{ color: COLORS.textSecondary, marginTop: 6 }}>Ready for Stitch UI implementation</Text>
    </View>
  );
}

function GoLiveLauncher() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [modalVisible, setModalVisible] = useState(false);
  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bgPrimary, alignItems: "center", justifyContent: "center", gap: 16, padding: 24 }}>
      <Text style={{ color: COLORS.textPrimary, fontSize: 18, fontWeight: "700" }}>Go Live (+)</Text>
      <TouchableOpacity
        style={{ backgroundColor: COLORS.accentMagenta, paddingHorizontal: 28, paddingVertical: 12, borderRadius: RADIUS.md }}
        onPress={() => setModalVisible(true)}
      >
        <Text style={{ color: COLORS.textPrimary, fontWeight: "700", fontSize: 14 }}>Create Room</Text>
      </TouchableOpacity>
      <GoLiveModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        onCreate={(roomId, title) => navigation.navigate("VoiceRoom", { roomId, title })}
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
        options={{ tabBarIcon: ({ color, size }) => <PlusCircle color={color} size={size} /> }}
      >
        {() => <GoLiveLauncher />}
      </Tab.Screen>
      <Tab.Screen
        name="Chat"
        options={{ tabBarIcon: ({ color, size }) => <MessageCircle color={color} size={size} /> }}
      >
        {() => <PlaceholderScreen label="Chat & 1v1 VoIP" />}
      </Tab.Screen>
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

